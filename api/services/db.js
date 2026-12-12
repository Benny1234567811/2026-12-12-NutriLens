/**
 * Supabase Client Wrapper — server-side database access.
 *
 * Uses @supabase/supabase-js with the anon public key. Current RLS policies
 * allow full table access with this key. The client is a singleton, lazily
 * initialized.
 */

let client = null;

function getClient() {
  if (client) return client;

  const { createClient } = require("@supabase/supabase-js");

  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    console.error(
      "[db] SUPABASE_URL / SUPABASE_ANON_KEY are not set — all backend DB calls will fail."
    );
    // Return a stub that throws a clear error rather than crashing on import.
    const stub = () => {
      throw new Error(
        "[db] Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in api/.env."
      );
    };
    return {
      from: stub,
      rpc: stub,
      auth: { getSession: async () => ({ data: { session: null }, error: null }) },
    };
  }

  client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log("[db] Supabase client initialized");
  return client;
}

/**
 * Fetch all records from a table with optional filters.
 * Supabase speaks PostgREST — filter is a SQL-like predicate string.
 */
async function findAll(collection, options = {}) {
  const client = getClient();
  const { sort, expand, limit } = options;

  let query = client.from(collection).select("*");
  if (sort) query = query.order(sort, { ascending: false });
  if (expand) query = query.select(`*, ${expand}`);
  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Fetch a single record by ID.
 */
async function findById(collection, id, options = {}) {
  const client = getClient();
  const { expand } = options;

  let query = client.from(collection).select(expand ? `*, ${expand}` : "*").eq("id", id);
  const { data, error } = await query.single();
  if (error) throw error;
  return data;
}

/**
 * Fetch records with a filter (returns array).
 *
 * Accepts two filter forms:
 *   1. Legacy PocketBase predicate string: `scan_id = "scan-1"` or `user_id = "abc"`
 *      — translated to a Supabase `.eq(column, value)` equality filter.
 *   2. A plain object of `{ column: value }` equalities (most robust).
 */
async function findWhere(collection, filter, options = {}) {
  const client = getClient();
  const { sort, expand, limit } = options;

  let query = client.from(collection).select("*");

  // Apply equality filter(s)
  if (filter) {
    if (typeof filter === "string") {
      const parsed = parsePocketbaseFilter(filter);
      for (const [column, value] of Object.entries(parsed)) {
        query = query.eq(column, value);
      }
    } else if (typeof filter === "object") {
      for (const [column, value] of Object.entries(filter)) {
        query = query.eq(column, value);
      }
    }
  }

  if (sort) query = query.order(sort, { ascending: false });
  if (expand) query = query.select(`*, ${expand}`);
  if (limit) query = query.limit(limit);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

/**
 * Translate a PocketBase-style filter string into an equality object.
 * Supports: `column = "value"` (with optional double quotes around value).
 * Returns `{}` for unsupported complex filters (caller gets all rows — same
 * as PocketBase's permissive default in earlier code).
 */
function parsePocketbaseFilter(filter) {
  const out = {};
  const match = filter.match(/(\w+)\s*=\s*"?([^"]+)"?/);
  if (match) {
    out[match[1]] = match[2];
  }
  return out;
}

/**
 * Update a record by ID.
 */
async function update(collection, id, data) {
  const client = getClient();
  const { data: _data, error } = await client.from(collection).update(data).eq("id", id);
  if (error) throw error;
  return _data;
}

/**
 * Insert records (single object or array) into a table.
 * Returns the inserted record(s).
 */
async function insert(collection, rows) {
  const client = getClient();
  const rowsArray = Array.isArray(rows) ? rows : [rows];
  const { data, error } = await client.from(collection).insert(rowsArray).select();
  if (error) throw error;
  return Array.isArray(rows) ? data : (data?.[0] ?? rows);
}

module.exports = { getClient, findAll, findById, findWhere, update, insert };
