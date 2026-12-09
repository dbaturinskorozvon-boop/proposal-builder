import { promises as fs } from "fs";
import { extname, join, normalize, sep } from "path";
import type { Response } from "express";

/**
 * Отдача файлов фронтенда: раздача ходит по public/, и список запрещённого держит на замке
 * всё остальное, что лежит в проекте рядом, — справочник с телефонами и ценами (он выходит
 * только через /data.json из базы), демо-реестр, первичные пароли и исходники.
 */

/** эти адреса принадлежат API или не являются страницами — на диск за ними не идём */
const RESERVED_TOP = new Set(["api", "admin", "admin.html", "data.json", "assets"]);

/**
 * Служебные каталоги проекта. Наружу отдаётся только public/, поэтому этот список — вторая
 * страховка: если корень раздачи когда-нибудь поднимут до корня проекта, исходники, база и
 * справочник всё равно не откроются.
 */
const DENIED_DIRS = new Set([
  "src",
  "dist",
  "test",
  "views",
  "seeds",
  "data",
  "docs",
  "v1",
  "node_modules",
  "migrations",
  "backup",
  "server",
  "scripts",
  ".git",
  ".github",
  ".vscode",
]);

/** файлы проекта: данные справочника, демо-реестр, манифесты, описания проекта */
const DENIED_FILES = new Set([
  "data.json",
  "proposals.json",
  "package.json",
  "package-lock.json",
  "nest-cli.json",
  "tsconfig.json",
  "tsconfig.build.json",
  ".eslintrc.js",
  ".prettierrc",
  ".gitignore",
  "README.md",
  "INITIAL_ACCESS.txt",
]);

/** отдаём только то, что нужно странице: расширения по белому списку (.json исключён целиком) */
const ALLOWED_EXTENSIONS = new Set([
  ".html",
  ".css",
  ".js",
  ".png",
  ".jpg",
  ".jpeg",
  ".svg",
  ".ico",
  ".txt",
  ".webp",
  ".woff",
  ".woff2",
]);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

/** true, если путь безопасен и его можно показать */
export function isPublicPath(requested: string): boolean {
  // normalize сворачивает ../ внутрь пути — проверяем после неё и на обеих формах разделителя
  const path = normalize(requested)
    .replace(/^[/\\]+/, "")
    .replace(/\\/g, "/");
  if (!path || path.includes("..") || path.includes("\0")) return false;

  const segments = path.split("/").filter(Boolean);
  if (!segments.length) return false;
  if (segments.some((segment) => segment.startsWith("."))) return false; // .git, .DS_Store и прочее
  if (DENIED_DIRS.has(segments[0])) return false;
  if (RESERVED_TOP.has(segments[0])) return false;
  if (DENIED_FILES.has(segments[segments.length - 1])) return false;

  const extension = extname(segments[segments.length - 1]).toLowerCase();
  return ALLOWED_EXTENSIONS.has(extension);
}

/** заголовок кэша: страницу не кэшируем (после правки админки человек должен увидеть свежую), ресурсы — пять минут */
function cacheHeaders(res: Response, path: string): void {
  const extension = extname(path).toLowerCase();
  res.setHeader("Cache-Control", extension === ".html" ? "no-store" : "public, max-age=300");
}

/** читает файл и отдаёт; false — файла нет (вызывающий отвечает 404) */
export async function sendPublicFile(root: string, requested: string, res: Response): Promise<boolean> {
  if (!isPublicPath(requested)) return false;
  const absolute = join(root, requested.startsWith("/") ? requested.slice(1) : requested);
  // вторая страховка: собранный путь обязан остаться внутри корня
  if (absolute !== root && !absolute.startsWith(root + sep)) return false;

  try {
    const body = await fs.readFile(absolute);
    res.setHeader("Content-Type", MIME[extname(absolute).toLowerCase()] || "application/octet-stream");
    cacheHeaders(res, absolute);
    res.end(body);
    return true;
  } catch {
    return false; // нет файла, нет прав, это каталог — одинаковый ответ 404
  }
}
