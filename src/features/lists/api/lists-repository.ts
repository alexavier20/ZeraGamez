import { z } from 'zod';

import { DataError, toDataError } from '@/shared/supabase/data-error';

import {
  normalizeCreateListInput,
  type CompletedGameSnapshot,
  type CreateListInput,
  type GameSnapshot,
  type ListGame,
  type UserListSummary,
} from '../model/lists';

interface TransportResponse {
  readonly data: unknown;
  readonly error: unknown;
}

interface CreatedListInsert {
  readonly description: string | null;
  readonly name: string;
  readonly system_key: null;
  readonly user_id: string;
}

interface SingleRowPort {
  single(): PromiseLike<unknown>;
}

interface SelectRowPort {
  select(columns: string): SingleRowPort;
}

interface UpdateListPort {
  eq(column: 'id', value: number): SelectRowPort;
}

interface ListsTablePort {
  insert(values: CreatedListInsert): SelectRowPort;
  update?(values: { readonly is_favorite: boolean }): UpdateListPort;
}

interface SupabaseListsPort {
  from(table: 'lists'): ListsTablePort;
  rpc(name: string, args?: Readonly<Record<string, unknown>>): PromiseLike<unknown>;
}

export interface ListsRepository {
  addGameToLists(game: GameSnapshot, listIds: readonly number[]): Promise<readonly number[]>;
  createList(userId: string, input: CreateListInput): Promise<UserListSummary>;
  deleteList(listId: number): Promise<void>;
  getCompletedIds?(igdbIds: readonly number[]): Promise<ReadonlySet<number>>;
  getListCoverGameIds?(listId: number): Promise<readonly number[]>;
  getListGames(listId: number): Promise<readonly ListGame[]>;
  getWantToPlayIds(igdbIds: readonly number[]): Promise<ReadonlySet<number>>;
  listSummaries(): Promise<readonly UserListSummary[]>;
  moveGameInList(listId: number, igdbId: number, position: number): Promise<void>;
  removeGameFromList(listId: number, igdbId: number): Promise<boolean>;
  setCompleted?(game: CompletedGameSnapshot, desired: boolean): Promise<boolean>;
  setListFavorite?(listId: number, desired: boolean): Promise<void>;
  setListCoverGameIds?(listId: number, igdbIds: readonly number[]): Promise<void>;
  setWantToPlay(game: CompletedGameSnapshot, desired: boolean): Promise<boolean>;
  updateList(listId: number, input: CreateListInput): Promise<void>;
}

const MAX_ADD_LIST_IDS = 1_000;
const MEMBERSHIP_RPC_CHUNK_SIZE = 100;
const MAX_COVER_URL_LENGTH = 2_048;
const canonicalIgdbCoverPattern =
  /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_cover_big_2x\/[A-Za-z0-9_-]+\.jpg$/;
const databaseIdSchema = z.number().int().positive().refine(Number.isSafeInteger);
const listPositionSchema = z.number().int().nonnegative().max(2_147_483_647);

const userIdSchema = z.uuid();

const isoCivilDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealIsoCivilDate);

const gameSnapshotInputSchema = z.object({
  coverUrl: z
    .string()
    .trim()
    .max(MAX_COVER_URL_LENGTH)
    .refine((value) => canonicalIgdbCoverPattern.test(value))
    .nullable(),
  igdbId: databaseIdSchema,
  name: z.string().trim().min(1).max(200),
  releaseDate: isoCivilDateSchema,
});
const completedGameSnapshotInputSchema = gameSnapshotInputSchema.extend({
  releaseDate: isoCivilDateSchema.nullable(),
});

const addListIdsInputSchema = z.array(databaseIdSchema).min(1);
const igdbIdsInputSchema = z.array(databaseIdSchema);
const listCoverGameIdsInputSchema = z.array(databaseIdSchema).max(3).refine(uniqueIds);
const desiredStateInputSchema = z.boolean();

const listSummaryRowSchema = z.object({
  covers: z.array(z.string()),
  description: z.string().max(500).nullable(),
  game_count: z.number().int().nonnegative().refine(Number.isSafeInteger),
  id: databaseIdSchema,
  is_favorite: z.boolean().default(false),
  name: z.string().min(1).max(80),
  system_key: z.enum(['completed', 'want_to_play']).nullable(),
});

const listSummaryRowsSchema = z.array(listSummaryRowSchema);

const createdListRowSchema = z.object({
  description: z.string().max(500).nullable(),
  id: databaseIdSchema,
  name: z.string().min(1).max(80),
  system_key: z.null(),
});
const updatedListRowSchema = z.object({ id: databaseIdSchema });

const databaseIdArraySchema = z.array(databaseIdSchema);
const listCoverGameRowsSchema = z.array(z.object({ igdb_id: databaseIdSchema })).max(3);
const wantToPlayRowsSchema = z.array(z.object({ igdb_id: databaseIdSchema }));
const listGameRowSchema = z.object({
  cover_url: z
    .string()
    .trim()
    .max(MAX_COVER_URL_LENGTH)
    .refine((value) => canonicalIgdbCoverPattern.test(value))
    .nullable(),
  igdb_id: databaseIdSchema,
  name: z.string().trim().min(1).max(200),
  release_date: isoCivilDateSchema.nullable(),
});
const listGameRowsSchema = z.array(listGameRowSchema);
const toggleResultSchema = z.boolean();
const listMutationResultSchema = z.boolean();

const transportEnvelopeSchema = z
  .record(z.string(), z.unknown())
  .refine(
    (value) =>
      Object.hasOwn(value, 'data') && Object.hasOwn(value, 'error') && value.error !== undefined,
  )
  .transform((value): TransportResponse => ({
    data: value.data,
    error: value.error,
  }));

export function createSupabaseListsRepository(client: SupabaseListsPort): ListsRepository {
  return {
    async addGameToLists(
      game: GameSnapshot,
      listIds: readonly number[],
    ): Promise<readonly number[]> {
      const normalizedGame = parseInput(gameSnapshotInputSchema, game);
      const validatedListIds = parseInput(addListIdsInputSchema, listIds);
      if (validatedListIds.length > MAX_ADD_LIST_IDS) throw new DataError('unexpected');
      const normalizedListIds = deduplicateIds(validatedListIds);

      const associatedListIds = await readData(
        () =>
          client.rpc('add_game_to_lists', {
            p_igdb_id: normalizedGame.igdbId,
            p_name: normalizedGame.name,
            p_cover_url: normalizedGame.coverUrl,
            p_release_date: normalizedGame.releaseDate,
            p_list_ids: normalizedListIds,
          }),
        databaseIdArraySchema,
      );

      return Object.freeze([...associatedListIds]);
    },

    async createList(userId: string, input: CreateListInput): Promise<UserListSummary> {
      const normalizedUserId = parseInput(userIdSchema, userId);
      const normalizedInput = normalizeListInput(input);
      const createdList = await readData(
        () =>
          client
            .from('lists')
            .insert({
              user_id: normalizedUserId,
              name: normalizedInput.name,
              description: normalizedInput.description || null,
              system_key: null,
            })
            .select('id,name,description,system_key')
            .single(),
        createdListRowSchema,
      );

      return toUserListSummary({
        ...createdList,
        covers: [],
        game_count: 0,
        is_favorite: false,
      });
    },

    async deleteList(listId: number): Promise<void> {
      const normalizedListId = parseInput(databaseIdSchema, listId);

      await readData(
        () => client.rpc('delete_user_list', { p_list_id: normalizedListId }),
        listMutationResultSchema,
      );
    },

    async getCompletedIds(igdbIds: readonly number[]): Promise<ReadonlySet<number>> {
      const normalizedIgdbIds = deduplicateIds(parseInput(igdbIdsInputSchema, igdbIds));
      if (normalizedIgdbIds.length === 0) return new RuntimeReadonlySet<number>();

      const loadedIds = new Set<number>();
      for (const chunk of chunkIds(normalizedIgdbIds, MEMBERSHIP_RPC_CHUNK_SIZE)) {
        const rows = await readData(
          () =>
            client.rpc('get_completed_igdb_ids', {
              p_igdb_ids: chunk,
            }),
          wantToPlayRowsSchema,
        );
        const requestedIds = new Set(chunk);
        for (const row of rows) {
          if (requestedIds.has(row.igdb_id)) loadedIds.add(row.igdb_id);
        }
      }

      return new RuntimeReadonlySet(loadedIds);
    },

    async getListGames(listId: number): Promise<readonly ListGame[]> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const rows = await readData(
        () => client.rpc('get_list_games', { p_list_id: normalizedListId }),
        listGameRowsSchema,
      );

      return Object.freeze(
        rows.map((row) =>
          Object.freeze({
            coverUrl: row.cover_url,
            igdbId: row.igdb_id,
            name: row.name,
            releaseDate: row.release_date,
          }),
        ),
      );
    },

    async getListCoverGameIds(listId: number): Promise<readonly number[]> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const rows = await readData(
        () => client.rpc('get_list_cover_game_ids', { p_list_id: normalizedListId }),
        listCoverGameRowsSchema,
      );

      return Object.freeze(rows.map((row) => row.igdb_id));
    },

    async getWantToPlayIds(igdbIds: readonly number[]): Promise<ReadonlySet<number>> {
      const normalizedIgdbIds = deduplicateIds(parseInput(igdbIdsInputSchema, igdbIds));
      if (normalizedIgdbIds.length === 0) return new RuntimeReadonlySet<number>();

      const loadedIds = new Set<number>();
      for (const chunk of chunkIds(normalizedIgdbIds, MEMBERSHIP_RPC_CHUNK_SIZE)) {
        const rows = await readData(
          () =>
            client.rpc('get_want_to_play_igdb_ids', {
              p_igdb_ids: chunk,
            }),
          wantToPlayRowsSchema,
        );
        const requestedIds = new Set(chunk);
        for (const row of rows) {
          if (requestedIds.has(row.igdb_id)) loadedIds.add(row.igdb_id);
        }
      }

      return new RuntimeReadonlySet(loadedIds);
    },

    async listSummaries(): Promise<readonly UserListSummary[]> {
      return loadListSummaries(client);
    },

    async moveGameInList(listId: number, igdbId: number, position: number): Promise<void> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const normalizedIgdbId = parseInput(databaseIdSchema, igdbId);
      const normalizedPosition = parseInput(listPositionSchema, position);

      await readData(
        () =>
          client.rpc('move_list_game', {
            p_list_id: normalizedListId,
            p_igdb_id: normalizedIgdbId,
            p_position: normalizedPosition,
          }),
        listMutationResultSchema,
      );
    },

    async removeGameFromList(listId: number, igdbId: number): Promise<boolean> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const normalizedIgdbId = parseInput(databaseIdSchema, igdbId);

      return readData(
        () =>
          client.rpc('remove_game_from_list', {
            p_list_id: normalizedListId,
            p_igdb_id: normalizedIgdbId,
          }),
        listMutationResultSchema,
      );
    },

    async setWantToPlay(game: CompletedGameSnapshot, desired: boolean): Promise<boolean> {
      const normalizedGame = parseInput(completedGameSnapshotInputSchema, game);
      const normalizedDesired = parseInput(desiredStateInputSchema, desired);

      return readData(
        () =>
          client.rpc('set_want_to_play', {
            p_igdb_id: normalizedGame.igdbId,
            p_name: normalizedGame.name,
            p_cover_url: normalizedGame.coverUrl,
            p_release_date: normalizedGame.releaseDate,
            p_desired: normalizedDesired,
          }),
        toggleResultSchema,
      );
    },

    async setListFavorite(listId: number, desired: boolean): Promise<void> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const normalizedDesired = parseInput(desiredStateInputSchema, desired);
      const listsTable = client.from('lists');
      const updateFavorite = listsTable.update?.bind(listsTable);
      if (updateFavorite === undefined) throw new DataError('unexpected');

      await readData(
        () =>
          updateFavorite({ is_favorite: normalizedDesired })
            .eq('id', normalizedListId)
            .select('id')
            .single(),
        updatedListRowSchema,
      );
    },

    async setCompleted(game: CompletedGameSnapshot, desired: boolean): Promise<boolean> {
      const normalizedGame = parseInput(completedGameSnapshotInputSchema, game);
      const normalizedDesired = parseInput(desiredStateInputSchema, desired);

      return readData(
        () =>
          client.rpc('set_completed', {
            p_igdb_id: normalizedGame.igdbId,
            p_name: normalizedGame.name,
            p_cover_url: normalizedGame.coverUrl,
            p_release_date: normalizedGame.releaseDate,
            p_desired: normalizedDesired,
          }),
        toggleResultSchema,
      );
    },

    async setListCoverGameIds(listId: number, igdbIds: readonly number[]): Promise<void> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const normalizedIgdbIds = parseInput(listCoverGameIdsInputSchema, igdbIds);

      await readData(
        () =>
          client.rpc('set_list_cover_game_ids', {
            p_list_id: normalizedListId,
            p_igdb_ids: normalizedIgdbIds,
          }),
        listMutationResultSchema,
      );
    },

    async updateList(listId: number, input: CreateListInput): Promise<void> {
      const normalizedListId = parseInput(databaseIdSchema, listId);
      const normalizedInput = normalizeListInput(input);

      await readData(
        () =>
          client.rpc('update_list', {
            p_list_id: normalizedListId,
            p_name: normalizedInput.name,
            p_description: normalizedInput.description || null,
          }),
        listMutationResultSchema,
      );
    },
  };
}

class RuntimeReadonlySet<Value> implements ReadonlySet<Value> {
  readonly #values: Set<Value>;
  readonly [Symbol.toStringTag] = 'Set';

  constructor(values: Iterable<Value> = []) {
    this.#values = new Set(values);
  }

  get size(): number {
    return this.#values.size;
  }

  [Symbol.iterator](): SetIterator<Value> {
    return this.#values[Symbol.iterator]();
  }

  entries(): SetIterator<[Value, Value]> {
    return this.#values.entries();
  }

  forEach(
    callback: (value: Value, secondValue: Value, set: ReadonlySet<Value>) => void,
    thisArg?: unknown,
  ): void {
    for (const value of this.#values) callback.call(thisArg, value, value, this);
  }

  has(value: Value): boolean {
    return this.#values.has(value);
  }

  keys(): SetIterator<Value> {
    return this.#values.keys();
  }

  values(): SetIterator<Value> {
    return this.#values.values();
  }
}

function deduplicateIds(ids: readonly number[]): readonly number[] {
  return [...new Set(ids)];
}

function uniqueIds(ids: readonly number[]): boolean {
  return new Set(ids).size === ids.length;
}

function chunkIds(ids: readonly number[], size: number): readonly (readonly number[])[] {
  const chunks: number[][] = [];
  for (let start = 0; start < ids.length; start += size) {
    chunks.push(ids.slice(start, start + size));
  }
  return chunks;
}

function toUserListSummary(row: z.infer<typeof listSummaryRowSchema>): UserListSummary {
  return Object.freeze({
    covers: Object.freeze([...row.covers]),
    description: row.description,
    gameCount: row.game_count,
    id: row.id,
    isFavorite: row.is_favorite,
    name: row.name,
    systemKey: row.system_key,
  });
}

async function loadListSummaries(client: SupabaseListsPort): Promise<readonly UserListSummary[]> {
  const rows = await readData(() => client.rpc('get_my_lists'), listSummaryRowsSchema);

  return Object.freeze(rows.map(toUserListSummary));
}

async function readData<Output>(
  operation: () => PromiseLike<unknown>,
  schema: z.ZodType<Output>,
): Promise<Output> {
  const response = parseInput(transportEnvelopeSchema, await callTransport(operation));
  if (response.error !== null) throw toDataError(response.error);

  return parseInput(schema, response.data);
}

async function callTransport<Result>(operation: () => PromiseLike<Result>): Promise<Result> {
  try {
    return await operation();
  } catch (error) {
    throw toDataError(error);
  }
}

function normalizeListInput(input: CreateListInput): CreateListInput {
  try {
    return normalizeCreateListInput(input);
  } catch (error) {
    throw toDataError(error);
  }
}

function parseInput<Output>(schema: z.ZodType<Output>, input: unknown): Output {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new DataError('unexpected', { cause: parsed.error });

  return parsed.data;
}

function isRealIsoCivilDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}
