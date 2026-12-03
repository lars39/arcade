// node_modules/@netlify/blobs/dist/chunk-XR3MUBBK.js
var NF_ERROR = "x-nf-error";
var NF_REQUEST_ID = "x-nf-request-id";
var BlobsInternalError = class extends Error {
  constructor(res) {
    let details = res.headers.get(NF_ERROR) || `${res.status} status code`;
    if (res.headers.has(NF_REQUEST_ID)) {
      details += `, ID: ${res.headers.get(NF_REQUEST_ID)}`;
    }
    super(`Netlify Blobs has generated an internal error (${details})`);
    this.name = "BlobsInternalError";
  }
};
var collectIterator = async (iterator) => {
  const result = [];
  for await (const item of iterator) {
    result.push(item);
  }
  return result;
};
var base64Decode = (input) => {
  const { Buffer } = globalThis;
  if (Buffer) {
    return Buffer.from(input, "base64").toString();
  }
  return atob(input);
};
var base64Encode = (input) => {
  const { Buffer } = globalThis;
  if (Buffer) {
    return Buffer.from(input).toString("base64");
  }
  return btoa(input);
};
var getEnvironment = () => {
  const { Deno, Netlify, process } = globalThis;
  return Netlify?.env ?? Deno?.env ?? {
    delete: (key) => delete process?.env[key],
    get: (key) => process?.env[key],
    has: (key) => Boolean(process?.env[key]),
    set: (key, value) => {
      if (process?.env) {
        process.env[key] = value;
      }
    },
    toObject: () => process?.env ?? {}
  };
};
var getEnvironmentContext = () => {
  const context = globalThis.netlifyBlobsContext || getEnvironment().get("NETLIFY_BLOBS_CONTEXT");
  if (typeof context !== "string" || !context) {
    return {};
  }
  const data = base64Decode(context);
  try {
    return JSON.parse(data);
  } catch {
  }
  return {};
};
var MissingBlobsEnvironmentError = class extends Error {
  constructor(requiredProperties) {
    super(
      `The environment has not been configured to use Netlify Blobs. To use it manually, supply the following properties when creating a store: ${requiredProperties.join(
        ", "
      )}`
    );
    this.name = "MissingBlobsEnvironmentError";
  }
};
var BASE64_PREFIX = "b64;";
var METADATA_HEADER_INTERNAL = "x-amz-meta-user";
var METADATA_HEADER_EXTERNAL = "netlify-blobs-metadata";
var METADATA_MAX_SIZE = 2 * 1024;
var encodeMetadata = (metadata) => {
  if (!metadata) {
    return null;
  }
  const encodedObject = base64Encode(JSON.stringify(metadata));
  const payload = `b64;${encodedObject}`;
  if (METADATA_HEADER_EXTERNAL.length + payload.length > METADATA_MAX_SIZE) {
    throw new Error("Metadata object exceeds the maximum size");
  }
  return payload;
};
var decodeMetadata = (header) => {
  if (!header || !header.startsWith(BASE64_PREFIX)) {
    return {};
  }
  const encodedData = header.slice(BASE64_PREFIX.length);
  const decodedData = base64Decode(encodedData);
  const metadata = JSON.parse(decodedData);
  return metadata;
};
var getMetadataFromResponse = (response) => {
  if (!response.headers) {
    return {};
  }
  const value = response.headers.get(METADATA_HEADER_EXTERNAL) || response.headers.get(METADATA_HEADER_INTERNAL);
  try {
    return decodeMetadata(value);
  } catch {
    throw new Error(
      "An internal error occurred while trying to retrieve the metadata for an entry. Please try updating to the latest version of the Netlify Blobs client."
    );
  }
};
var BlobsConsistencyError = class extends Error {
  constructor() {
    super(
      `Netlify Blobs has failed to perform a read using strong consistency because the environment has not been configured with a 'uncachedEdgeURL' property`
    );
    this.name = "BlobsConsistencyError";
  }
};
var regions = {
  "us-east-1": true,
  "us-east-2": true,
  "eu-central-1": true,
  "ap-southeast-1": true,
  "ap-southeast-2": true
};
var isValidRegion = (input) => Object.keys(regions).includes(input);
var InvalidBlobsRegionError = class extends Error {
  constructor(region) {
    super(
      `${region} is not a supported Netlify Blobs region. Supported values are: ${Object.keys(regions).join(", ")}.`
    );
    this.name = "InvalidBlobsRegionError";
  }
};
var DEFAULT_RETRY_DELAY = getEnvironment().get("NODE_ENV") === "test" ? 1 : 5e3;
var MIN_RETRY_DELAY = 1e3;
var MAX_RETRY = 5;
var RATE_LIMIT_HEADER = "X-RateLimit-Reset";
var fetchAndRetry = async (fetch, url, options, attemptsLeft = MAX_RETRY) => {
  try {
    const res = await fetch(url, options);
    if (attemptsLeft > 0 && (res.status === 429 || res.status >= 500)) {
      const delay = getDelay(res.headers.get(RATE_LIMIT_HEADER));
      await sleep(delay);
      return fetchAndRetry(fetch, url, options, attemptsLeft - 1);
    }
    return res;
  } catch (error) {
    if (attemptsLeft === 0) {
      throw error;
    }
    const delay = getDelay();
    await sleep(delay);
    return fetchAndRetry(fetch, url, options, attemptsLeft - 1);
  }
};
var getDelay = (rateLimitReset) => {
  if (!rateLimitReset) {
    return DEFAULT_RETRY_DELAY;
  }
  return Math.max(Number(rateLimitReset) * 1e3 - Date.now(), MIN_RETRY_DELAY);
};
var sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});
var SIGNED_URL_ACCEPT_HEADER = "application/json;type=signed-url";
var Client = class {
  constructor({ apiURL, consistency, edgeURL, fetch, region, siteID, token, uncachedEdgeURL }) {
    this.apiURL = apiURL;
    this.consistency = consistency ?? "eventual";
    this.edgeURL = edgeURL;
    this.fetch = fetch ?? globalThis.fetch;
    this.region = region;
    this.siteID = siteID;
    this.token = token;
    this.uncachedEdgeURL = uncachedEdgeURL;
    if (!this.fetch) {
      throw new Error(
        "Netlify Blobs could not find a `fetch` client in the global scope. You can either update your runtime to a version that includes `fetch` (like Node.js 18.0.0 or above), or you can supply your own implementation using the `fetch` property."
      );
    }
  }
  async getFinalRequest({
    consistency: opConsistency,
    key,
    metadata,
    method,
    parameters = {},
    storeName
  }) {
    const encodedMetadata = encodeMetadata(metadata);
    const consistency = opConsistency ?? this.consistency;
    let urlPath = `/${this.siteID}`;
    if (storeName) {
      urlPath += `/${storeName}`;
    }
    if (key) {
      urlPath += `/${key}`;
    }
    if (this.edgeURL) {
      if (consistency === "strong" && !this.uncachedEdgeURL) {
        throw new BlobsConsistencyError();
      }
      const headers = {
        authorization: `Bearer ${this.token}`
      };
      if (encodedMetadata) {
        headers[METADATA_HEADER_INTERNAL] = encodedMetadata;
      }
      if (this.region) {
        urlPath = `/region:${this.region}${urlPath}`;
      }
      const url2 = new URL(urlPath, consistency === "strong" ? this.uncachedEdgeURL : this.edgeURL);
      for (const key2 in parameters) {
        url2.searchParams.set(key2, parameters[key2]);
      }
      return {
        headers,
        url: url2.toString()
      };
    }
    const apiHeaders = { authorization: `Bearer ${this.token}` };
    const url = new URL(`/api/v1/blobs${urlPath}`, this.apiURL ?? "https://api.netlify.com");
    for (const key2 in parameters) {
      url.searchParams.set(key2, parameters[key2]);
    }
    if (this.region) {
      url.searchParams.set("region", this.region);
    }
    if (storeName === void 0 || key === void 0) {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    if (encodedMetadata) {
      apiHeaders[METADATA_HEADER_EXTERNAL] = encodedMetadata;
    }
    if (method === "head" || method === "delete") {
      return {
        headers: apiHeaders,
        url: url.toString()
      };
    }
    const res = await this.fetch(url.toString(), {
      headers: { ...apiHeaders, accept: SIGNED_URL_ACCEPT_HEADER },
      method
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
    const { url: signedURL } = await res.json();
    const userHeaders = encodedMetadata ? { [METADATA_HEADER_INTERNAL]: encodedMetadata } : void 0;
    return {
      headers: userHeaders,
      url: signedURL
    };
  }
  async makeRequest({
    body,
    consistency,
    headers: extraHeaders,
    key,
    metadata,
    method,
    parameters,
    storeName
  }) {
    const { headers: baseHeaders = {}, url } = await this.getFinalRequest({
      consistency,
      key,
      metadata,
      method,
      parameters,
      storeName
    });
    const headers = {
      ...baseHeaders,
      ...extraHeaders
    };
    if (method === "put") {
      headers["cache-control"] = "max-age=0, stale-while-revalidate=60";
    }
    const options = {
      body,
      headers,
      method
    };
    if (body instanceof ReadableStream) {
      options.duplex = "half";
    }
    return fetchAndRetry(this.fetch, url, options);
  }
};
var getClientOptions = (options, contextOverride) => {
  const context = contextOverride ?? getEnvironmentContext();
  const siteID = context.siteID ?? options.siteID;
  const token = context.token ?? options.token;
  if (!siteID || !token) {
    throw new MissingBlobsEnvironmentError(["siteID", "token"]);
  }
  if (options.region !== void 0 && !isValidRegion(options.region)) {
    throw new InvalidBlobsRegionError(options.region);
  }
  const clientOptions = {
    apiURL: context.apiURL ?? options.apiURL,
    consistency: options.consistency,
    edgeURL: context.edgeURL ?? options.edgeURL,
    fetch: options.fetch,
    region: options.region,
    siteID,
    token,
    uncachedEdgeURL: context.uncachedEdgeURL ?? options.uncachedEdgeURL
  };
  return clientOptions;
};

// node_modules/@netlify/blobs/dist/main.js
var DEPLOY_STORE_PREFIX = "deploy:";
var LEGACY_STORE_INTERNAL_PREFIX = "netlify-internal/legacy-namespace/";
var SITE_STORE_PREFIX = "site:";
var Store = class _Store {
  constructor(options) {
    this.client = options.client;
    if ("deployID" in options) {
      _Store.validateDeployID(options.deployID);
      let name = DEPLOY_STORE_PREFIX + options.deployID;
      if (options.name) {
        name += `:${options.name}`;
      }
      this.name = name;
    } else if (options.name.startsWith(LEGACY_STORE_INTERNAL_PREFIX)) {
      const storeName = options.name.slice(LEGACY_STORE_INTERNAL_PREFIX.length);
      _Store.validateStoreName(storeName);
      this.name = storeName;
    } else {
      _Store.validateStoreName(options.name);
      this.name = SITE_STORE_PREFIX + options.name;
    }
  }
  async delete(key) {
    const res = await this.client.makeRequest({ key, method: "delete", storeName: this.name });
    if (![200, 204, 404].includes(res.status)) {
      throw new BlobsInternalError(res);
    }
  }
  async get(key, options) {
    const { consistency, type } = options ?? {};
    const res = await this.client.makeRequest({ consistency, key, method: "get", storeName: this.name });
    if (res.status === 404) {
      return null;
    }
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
    if (type === void 0 || type === "text") {
      return res.text();
    }
    if (type === "arrayBuffer") {
      return res.arrayBuffer();
    }
    if (type === "blob") {
      return res.blob();
    }
    if (type === "json") {
      return res.json();
    }
    if (type === "stream") {
      return res.body;
    }
    throw new BlobsInternalError(res);
  }
  async getMetadata(key, { consistency } = {}) {
    const res = await this.client.makeRequest({ consistency, key, method: "head", storeName: this.name });
    if (res.status === 404) {
      return null;
    }
    if (res.status !== 200 && res.status !== 304) {
      throw new BlobsInternalError(res);
    }
    const etag = res?.headers.get("etag") ?? void 0;
    const metadata = getMetadataFromResponse(res);
    const result = {
      etag,
      metadata
    };
    return result;
  }
  async getWithMetadata(key, options) {
    const { consistency, etag: requestETag, type } = options ?? {};
    const headers = requestETag ? { "if-none-match": requestETag } : void 0;
    const res = await this.client.makeRequest({
      consistency,
      headers,
      key,
      method: "get",
      storeName: this.name
    });
    if (res.status === 404) {
      return null;
    }
    if (res.status !== 200 && res.status !== 304) {
      throw new BlobsInternalError(res);
    }
    const responseETag = res?.headers.get("etag") ?? void 0;
    const metadata = getMetadataFromResponse(res);
    const result = {
      etag: responseETag,
      metadata
    };
    if (res.status === 304 && requestETag) {
      return { data: null, ...result };
    }
    if (type === void 0 || type === "text") {
      return { data: await res.text(), ...result };
    }
    if (type === "arrayBuffer") {
      return { data: await res.arrayBuffer(), ...result };
    }
    if (type === "blob") {
      return { data: await res.blob(), ...result };
    }
    if (type === "json") {
      return { data: await res.json(), ...result };
    }
    if (type === "stream") {
      return { data: res.body, ...result };
    }
    throw new Error(`Invalid 'type' property: ${type}. Expected: arrayBuffer, blob, json, stream, or text.`);
  }
  list(options = {}) {
    const iterator = this.getListIterator(options);
    if (options.paginate) {
      return iterator;
    }
    return collectIterator(iterator).then(
      (items) => items.reduce(
        (acc, item) => ({
          blobs: [...acc.blobs, ...item.blobs],
          directories: [...acc.directories, ...item.directories]
        }),
        { blobs: [], directories: [] }
      )
    );
  }
  async set(key, data, { metadata } = {}) {
    _Store.validateKey(key);
    const res = await this.client.makeRequest({
      body: data,
      key,
      metadata,
      method: "put",
      storeName: this.name
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
  }
  async setJSON(key, data, { metadata } = {}) {
    _Store.validateKey(key);
    const payload = JSON.stringify(data);
    const headers = {
      "content-type": "application/json"
    };
    const res = await this.client.makeRequest({
      body: payload,
      headers,
      key,
      metadata,
      method: "put",
      storeName: this.name
    });
    if (res.status !== 200) {
      throw new BlobsInternalError(res);
    }
  }
  static formatListResultBlob(result) {
    if (!result.key) {
      return null;
    }
    return {
      etag: result.etag,
      key: result.key
    };
  }
  static validateKey(key) {
    if (key === "") {
      throw new Error("Blob key must not be empty.");
    }
    if (key.startsWith("/") || key.startsWith("%2F")) {
      throw new Error("Blob key must not start with forward slash (/).");
    }
    if (new TextEncoder().encode(key).length > 600) {
      throw new Error(
        "Blob key must be a sequence of Unicode characters whose UTF-8 encoding is at most 600 bytes long."
      );
    }
  }
  static validateDeployID(deployID) {
    if (!/^\w{1,24}$/.test(deployID)) {
      throw new Error(`'${deployID}' is not a valid Netlify deploy ID.`);
    }
  }
  static validateStoreName(name) {
    if (name.includes("/") || name.includes("%2F")) {
      throw new Error("Store name must not contain forward slashes (/).");
    }
    if (new TextEncoder().encode(name).length > 64) {
      throw new Error(
        "Store name must be a sequence of Unicode characters whose UTF-8 encoding is at most 64 bytes long."
      );
    }
  }
  getListIterator(options) {
    const { client, name: storeName } = this;
    const parameters = {};
    if (options?.prefix) {
      parameters.prefix = options.prefix;
    }
    if (options?.directories) {
      parameters.directories = "true";
    }
    return {
      [Symbol.asyncIterator]() {
        let currentCursor = null;
        let done = false;
        return {
          async next() {
            if (done) {
              return { done: true, value: void 0 };
            }
            const nextParameters = { ...parameters };
            if (currentCursor !== null) {
              nextParameters.cursor = currentCursor;
            }
            const res = await client.makeRequest({
              method: "get",
              parameters: nextParameters,
              storeName
            });
            let blobs = [];
            let directories = [];
            if (![200, 204, 404].includes(res.status)) {
              throw new BlobsInternalError(res);
            }
            if (res.status === 404) {
              done = true;
            } else {
              const page = await res.json();
              if (page.next_cursor) {
                currentCursor = page.next_cursor;
              } else {
                done = true;
              }
              blobs = (page.blobs ?? []).map(_Store.formatListResultBlob).filter(Boolean);
              directories = page.directories ?? [];
            }
            return {
              done: false,
              value: {
                blobs,
                directories
              }
            };
          }
        };
      }
    };
  }
};
var getStore = (input) => {
  if (typeof input === "string") {
    const clientOptions = getClientOptions({});
    const client = new Client(clientOptions);
    return new Store({ client, name: input });
  }
  if (typeof input?.name === "string" && typeof input?.siteID === "string" && typeof input?.token === "string") {
    const { name, siteID, token } = input;
    const clientOptions = getClientOptions(input, { siteID, token });
    if (!name || !siteID || !token) {
      throw new MissingBlobsEnvironmentError(["name", "siteID", "token"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, name });
  }
  if (typeof input?.name === "string") {
    const { name } = input;
    const clientOptions = getClientOptions(input);
    if (!name) {
      throw new MissingBlobsEnvironmentError(["name"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, name });
  }
  if (typeof input?.deployID === "string") {
    const clientOptions = getClientOptions(input);
    const { deployID } = input;
    if (!deployID) {
      throw new MissingBlobsEnvironmentError(["deployID"]);
    }
    const client = new Client(clientOptions);
    return new Store({ client, deployID });
  }
  throw new Error(
    "The `getStore` method requires the name of the store as a string or as the `name` property of an options object"
  );
};

// src/social.mjs
var ITEMS = { e: 24, s: 12, g: 8 };
var AVATARS = 20;
var NAME = /^[A-Za-z0-9_]{3,16}$/;
var GAMES = /^[a-z0-9-]{2,30}$/;
var ROOM = /^[A-Za-z0-9_.-]{1,64}$/;
var SESSION_DAYS = 60;
var SENDS_PER_HOUR = 60;
var INBOX_KEEP_DAYS = 30;
var MATCH_KEEP_MS = 3 * 3600 * 1e3;
var BAD = ["fuck", "fuk", "fck", "fuc", "fack", "phuck", "fcuk", "shit", "sht", "bitch", "btch", "cunt", "dick", "dik", "cock", "pussy", "penis", "vagina", "boob", "tits", "titty", "porn", "sex", "nude", "naked", "horny", "slut", "whore", "hoe", "rape", "rapist", "asshole", "dumbass", "jackass", "badass", "nazi", "hitler", "kkk", "nigg", "nigga", "niger", "negro", "fag", "faggot", "retard", "tard", "spic", "chink", "gook", "kike", "wetback", "tranny", "dyke", "coon", "paki", "ass", "arse", "anal", "anus", "bastard", "damn", "crap", "piss", "wank", "jizz", "cum", "semen", "dildo", "milf", "pedo", "pervert", "kill", "murder", "suicide", "drug", "weed", "cocaine", "meth", "heroin", "shoot", "terror", "isis", "bomb", "stupid", "idiot", "dumb", "loser", "ugly", "hate", "kys", "stfu", "wtf", "omfg", "pornhub", "onlyfans", "sexy", "69", "420", "666"];
var RESERVED = ["admin", "administrator", "mod", "moderator", "staff", "support", "official", "arcade", "thearcade", "playarcadeworld", "system", "server", "owner", "root", "claude", "anthropic", "netlify", "help", "null", "undefined", "guest", "player", "you", "rival"];
function cleanName(n) {
  const raw = n.toLowerCase();
  const l = raw.replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a").replace(/5/g, "s").replace(/7/g, "t").replace(/8/g, "b").replace(/9/g, "g").replace(/_/g, "");
  const squeezed = l.replace(/(.)\1+/g, "$1");
  if (RESERVED.includes(l) || RESERVED.includes(raw.replace(/_/g, ""))) return false;
  const SHORT = /* @__PURE__ */ new Set(["rape", "ass", "cum", "hoe", "anal", "tits", "sex", "kill", "hate", "die", "dumb", "crap", "coon", "paki", "spic", "meth", "weed", "shoot", "bomb", "ugly", "dik", "tard", "pedo", "wank", "cock", "dick", "arse", "anus", "fat"]);
  const words = raw.split(/[_0-9]+/).filter(Boolean).map((w) => w.replace(/(.)\1+/g, "$1"));
  const whole = [l, squeezed, ...raw.split(/[_0-9]+/).filter(Boolean)];
  for (const w of BAD) {
    if (/^\d+$/.test(w)) {
      if (raw.includes(w)) return false;
      continue;
    }
    if (SHORT.has(w)) {
      if (whole.includes(w) || words.includes(w)) return false;
    } else if (l.includes(w) || squeezed.includes(w)) return false;
  }
  return true;
}
var json = (o, s = 200) => new Response(JSON.stringify(o), {
  status: s,
  headers: { "content-type": "application/json", "cache-control": "no-store" }
});
var err = (code, s = 400) => json({ ok: false, err: code }, s);
var hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
var rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
var sha = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function pbkdf2(pass, salt) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 1e5 }, k, 256));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function keys(store, prefix) {
  const out = [];
  for await (const page of store.list({ prefix, paginate: true })) for (const b of page.blobs) out.push(b.key);
  return out;
}
var tail = (prefix, ks) => ks.map((k) => k.slice(prefix.length));
var lc = (n) => String(n || "").toLowerCase();
var itemOk = (it) => {
  const m = /^([esg])(\d{1,2})$/.exec(String(it || ""));
  return !!m && +m[2] < ITEMS[m[1]];
};
async function account(store, name) {
  return name ? await store.get("u/" + lc(name), { type: "json" }) : null;
}
async function session(store, req) {
  const h = req.headers.get("authorization") || "";
  const tok = h.startsWith("Bearer ") ? h.slice(7) : "";
  if (!/^[a-f0-9]{64}$/.test(tok)) return null;
  const s = await store.get("t/" + await sha(tok), { type: "json" });
  if (!s || s.e < Date.now()) return null;
  return s.n;
}
async function newSession(store, name) {
  const tok = rand(32);
  await store.setJSON("t/" + await sha(tok), { n: name, e: Date.now() + SESSION_DAYS * 864e5 });
  return tok;
}
async function count(store, prefix) {
  return (await keys(store, prefix)).length;
}
async function rateOk(store, me2) {
  const hour = Math.floor(Date.now() / 36e5);
  if (await count(store, `q/${me2}/${hour}/`) >= SENDS_PER_HOUR) return false;
  await store.set(`q/${me2}/${hour}/${rand(4)}`, "");
  return true;
}
async function blockedEither(store, a, b) {
  return !!await store.get(`b/${a}/${b}`) || !!await store.get(`b/${b}/${a}`);
}
async function areFriends(store, a, b) {
  return !!await store.get(`f/${a}/${b}`);
}
async function display(store, names) {
  const out = [];
  for (const n of names) {
    const u = await account(store, n);
    if (u) out.push({ n: u.n, a: u.a | 0 });
  }
  return out;
}
async function me(store, name, since) {
  const u = await account(store, name);
  if (!u) return err("gone", 401);
  const friends = await display(store, tail(`f/${name}/`, await keys(store, `f/${name}/`)));
  const incoming = await display(store, tail(`r/${name}/`, await keys(store, `r/${name}/`)));
  const outgoing = [];
  for (const k of await keys(store, `o/${name}/`)) {
    const to = k.slice(`o/${name}/`.length);
    if (await store.get(`r/${to}/${name}`) !== null) {
      const a = await account(store, to);
      if (a) outgoing.push({ n: a.n, a: a.a | 0 });
    } else await store.delete(k);
  }
  const blocked = await display(store, tail(`b/${name}/`, await keys(store, `b/${name}/`)));
  const cutoff = Date.now() - INBOX_KEEP_DAYS * 864e5;
  const inbox = [];
  const ik = tail(`i/${name}/`, await keys(store, `i/${name}/`)).sort().reverse();
  for (const k of ik) {
    const [ts36, from, item, ...ctx] = k.split("-");
    const ts = parseInt(ts36, 36);
    if (ts < cutoff || inbox.length >= 60) {
      await store.delete(`i/${name}/${k}`);
      continue;
    }
    const fu = await account(store, from);
    if (!fu) continue;
    inbox.push({ t: ts, from: fu.n, a: fu.a | 0, item, ctx: ctx.join("-") });
  }
  const seen = u.seen || 0;
  return json({ ok: true, name: u.n, avatar: u.a | 0, friends, incoming, outgoing, blocked, inbox, unread: inbox.filter((x) => x.t > seen).length, seen });
}
async function handle(req, store) {
  if (req.method !== "POST") return err("method", 405);
  let b = {};
  try {
    b = await req.json();
  } catch {
  }
  const op = String(b.op || "");
  if (op === "signup") {
    const name = String(b.name || ""), pass = String(b.pass || "");
    if (!NAME.test(name)) return err("name_format");
    if (!cleanName(name)) return err("name_rude");
    if (pass.length < 6 || pass.length > 72) return err("pass_short");
    const minute = Math.floor(Date.now() / 6e4);
    if (await count(store, `su/${minute}/`) >= 20) return err("busy", 429);
    if (await account(store, name)) return err("name_taken");
    await store.set(`su/${minute}/${rand(4)}`, "");
    const salt = rand(16);
    const a = Math.max(0, Math.min(AVATARS - 1, b.avatar | 0));
    await store.setJSON("u/" + lc(name), { n: name, s: salt, h: await pbkdf2(pass, salt), c: Date.now(), a, seen: 0 });
    return json({ ok: true, token: await newSession(store, lc(name)), name });
  }
  if (op === "login") {
    const name = lc(b.name), pass = String(b.pass || "");
    if (!NAME.test(name)) return err("bad_login", 401);
    const bucket = Math.floor(Date.now() / 6e5);
    if (await count(store, `lf/${name}/${bucket}/`) >= 10) return err("too_many", 429);
    const u = await account(store, name);
    if (!u || !same(await pbkdf2(pass, u.s), u.h)) {
      await store.set(`lf/${name}/${bucket}/${rand(4)}`, "");
      return err("bad_login", 401);
    }
    return json({ ok: true, token: await newSession(store, name), name: u.n });
  }
  const meName = await session(store, req);
  if (!meName) return err("login", 401);
  if (op === "logout") {
    const tok = (req.headers.get("authorization") || "").slice(7);
    await store.delete("t/" + await sha(tok));
    return json({ ok: true });
  }
  if (op === "me") return me(store, meName);
  if (op === "seen") {
    const u = await account(store, meName);
    if (!u) return err("gone", 401);
    u.seen = Math.min(Date.now(), Math.max(u.seen || 0, Number(b.t) || 0));
    await store.setJSON("u/" + meName, u);
    return json({ ok: true });
  }
  if (op === "avatar") {
    const u = await account(store, meName);
    if (!u) return err("gone", 401);
    u.a = Math.max(0, Math.min(AVATARS - 1, b.a | 0));
    await store.setJSON("u/" + meName, u);
    return json({ ok: true });
  }
  const other = lc(b.to || b.name || b.from);
  if (["request", "accept", "decline", "cancel", "unfriend", "block", "unblock", "send", "gift"].includes(op)) {
    if (!NAME.test(other) || other === meName) return err("who");
    if (!await account(store, other)) return err("no_user", 404);
  }
  if (op === "request") {
    if (await areFriends(store, meName, other)) return json({ ok: true, state: "friends" });
    if (await blockedEither(store, meName, other)) return json({ ok: true, state: "sent" });
    if (await store.get(`r/${meName}/${other}`) !== null) {
      await store.delete(`r/${meName}/${other}`);
      await store.set(`f/${meName}/${other}`, "1");
      await store.set(`f/${other}/${meName}`, "1");
      return json({ ok: true, state: "friends" });
    }
    if (!await rateOk(store, meName)) return err("slow_down", 429);
    await store.set(`r/${other}/${meName}`, "1");
    await store.set(`o/${meName}/${other}`, "1");
    return json({ ok: true, state: "sent" });
  }
  if (op === "accept") {
    if (await store.get(`r/${meName}/${other}`) === null) return err("no_request", 404);
    await store.delete(`r/${meName}/${other}`);
    await store.delete(`o/${other}/${meName}`);
    await store.set(`f/${meName}/${other}`, "1");
    await store.set(`f/${other}/${meName}`, "1");
    return json({ ok: true });
  }
  if (op === "decline") {
    await store.delete(`r/${meName}/${other}`);
    await store.delete(`o/${other}/${meName}`);
    return json({ ok: true });
  }
  if (op === "cancel") {
    await store.delete(`r/${other}/${meName}`);
    await store.delete(`o/${meName}/${other}`);
    return json({ ok: true });
  }
  if (op === "unfriend") {
    await store.delete(`f/${meName}/${other}`);
    await store.delete(`f/${other}/${meName}`);
    return json({ ok: true });
  }
  if (op === "block") {
    await store.set(`b/${meName}/${other}`, "1");
    for (const k of [`f/${meName}/${other}`, `f/${other}/${meName}`, `r/${meName}/${other}`, `r/${other}/${meName}`, `o/${meName}/${other}`, `o/${other}/${meName}`]) await store.delete(k);
    for (const k of await keys(store, `i/${meName}/`)) if (k.split("/")[2].split("-")[1] === other) await store.delete(k);
    return json({ ok: true });
  }
  if (op === "unblock") {
    await store.delete(`b/${meName}/${other}`);
    return json({ ok: true });
  }
  if (op === "send") {
    if (!itemOk(b.item) || b.item[0] === "g") return err("item");
    if (!await areFriends(store, meName, other)) return err("not_friends", 403);
    if (await blockedEither(store, meName, other)) return json({ ok: true });
    if (!await rateOk(store, meName)) return err("slow_down", 429);
    await store.set(`i/${other}/${Date.now().toString(36)}-${meName}-${b.item}-f`, "");
    return json({ ok: true });
  }
  const game = String(b.game || ""), room = String(b.room || "");
  if (["match", "partners", "gift"].includes(op) && (!GAMES.test(game) || !ROOM.test(room))) return err("room");
  if (op === "match") {
    await store.set(`m/${game}/${room}/${meName}`, String(Date.now()));
    return json({ ok: true });
  }
  if (op === "partners") {
    const pre = `m/${game}/${room}/`;
    if (await store.get(pre + meName) === null) return json({ ok: true, players: [] });
    const out = [];
    for (const n of tail(pre, await keys(store, pre))) {
      const t = Number(await store.get(pre + n)) || 0;
      if (Date.now() - t > MATCH_KEEP_MS) {
        await store.delete(pre + n);
        continue;
      }
      if (n === meName || await blockedEither(store, meName, n)) continue;
      const u = await account(store, n);
      if (!u) continue;
      out.push({ n: u.n, a: u.a | 0, friend: await areFriends(store, meName, n), asked: await store.get(`r/${n}/${meName}`) !== null });
    }
    return json({ ok: true, players: out });
  }
  if (op === "gift") {
    if (!itemOk(b.item)) return err("item");
    const pre = `m/${game}/${room}/`;
    const t1 = Number(await store.get(pre + meName)) || 0, t2 = Number(await store.get(pre + other)) || 0;
    if (!t1 || !t2 || Date.now() - Math.min(t1, t2) > MATCH_KEEP_MS) return err("not_in_match", 403);
    if (await blockedEither(store, meName, other)) return json({ ok: true });
    if (!await rateOk(store, meName)) return err("slow_down", 429);
    await store.set(`i/${other}/${Date.now().toString(36)}-${meName}-${b.item}-${game}`, "");
    return json({ ok: true });
  }
  return err("op");
}
var social_default = async (req) => {
  try {
    return await handle(req, globalThis.__socialStore || getStore("social"));
  } catch (e) {
    return err("server", 500);
  }
};
var config = { path: "/api/social" };
export {
  config,
  social_default as default
};
