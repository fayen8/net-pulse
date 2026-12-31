const ALLOWED_HOSTS = new Set(["docs.google.com"]);
const MAX_BYTES = 1_500_000;

function extractGid(url: URL): string {
  const fromQuery = url.searchParams.get("gid");
  if (fromQuery && /^\d+$/.test(fromQuery)) return fromQuery;
  const fromHash = url.hash.match(/gid=(\d+)/);
  if (fromHash) return fromHash[1];
  return "0";
}

export function toGoogleCsvUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("請貼上有效的 Google 試算表網址");
  }
  if (url.protocol !== "https:") throw new Error("試算表網址必須使用 https");
  if (!ALLOWED_HOSTS.has(url.hostname)) throw new Error("只接受 docs.google.com 的試算表連結");
  if (url.username || url.password) throw new Error("試算表網址格式不正確");

  const published = url.pathname.match(/^\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)\/(pub|pubhtml)?/);
  if (published) {
    return `https://docs.google.com/spreadsheets/d/e/${published[1]}/pub?output=csv`;
  }

  const standard = url.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!standard) throw new Error("無法辨識這個 Google 試算表連結");
  const gid = extractGid(url);
  return `https://docs.google.com/spreadsheets/d/${standard[1]}/export?format=csv&gid=${gid}`;
}

function assertAllowedRedirect(location: string, base: string): URL {
  const next = new URL(location, base);
  if (next.protocol !== "https:") throw new Error("試算表重新導向不安全");
  const host = next.hostname;
  if (host === "docs.google.com" || host.endsWith(".googleusercontent.com")) return next;
  throw new Error("試算表重新導向到未允許的網址");
}

export async function fetchGoogleSheetCsv(rawUrl: string): Promise<string> {
  let current = toGoogleCsvUrl(rawUrl);
  for (let hop = 0; hop < 5; hop += 1) {
    const response = await fetch(current, {
      method: "GET",
      redirect: "manual",
      headers: { accept: "text/csv,text/plain,*/*" },
      cache: "no-store",
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("試算表重新導向失敗");
      current = assertAllowedRedirect(location, current).toString();
      continue;
    }
    if (!response.ok) {
      throw new Error("無法讀取試算表，請確認連結已開啟共用或已發布為 CSV");
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > MAX_BYTES) throw new Error("試算表內容過大");
    const text = new TextDecoder("utf-8").decode(buffer);
    if (text.includes("<html") || text.includes("<HTML")) {
      throw new Error("讀到的不是 CSV。請將試算表設為知道連結的任何人可檢視，或發布到網路");
    }
    return text;
  }
  throw new Error("試算表重新導向次數過多");
}
