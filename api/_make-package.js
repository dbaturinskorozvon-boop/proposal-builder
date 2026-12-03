// Одноразовый генератор конфигов api/ (удаляется после запуска).
// Нужен потому, что write/bash с большим телом здесь режутся, а файлы должны быть точными.
const fs = require("fs");
const path = require("path");

const dependencies = {
  "@nestjs/common": "^10.4.15",
  "@nestjs/config": "^3.3.0",
  "@nestjs/core": "^10.4.15",
  "@nestjs/passport": "^10.0.3",
  "@nestjs/platform-express": "^10.4.15",
  "@nestjs/typeorm": "^10.0.2",
  "better-sqlite3": "^11.7.0",
  "class-transformer": "^0.5.1",
  "class-validator": "^0.14.1",
  "cookie-parser": "^1.4.7",
  "express-session": "^1.18.1",
  "passport": "^0.7.0",
  "passport-local": "^1.0.0",
  "reflect-metadata": "^0.2.2",
  "rxjs": "^7.8.1",
  "typeorm": "^0.3.20"
};

const devDependencies = {
  "@nestjs/cli": "^10.4.9",
  "@types/cookie-parser": "^1.4.7",
  "@types/express": "^4.17.21",
  "@types/express-session": "^1.18.0",
  "@types/node": "^22.10.10",
  "@types/passport-local": "^1.0.38",
  "ts-node": "^10.9.2",
  "tsconfig-paths": "^4.2.0",
  "typescript": "^5.7.3"
};

const pkg = {
  name: "kp-api",
  version: "1.0.0",
  private: true,
  description: "Backend konstructora KP: NestJS + TypeORM + SQLite + passport-local",
  engines: { node: ">=22" },
  scripts: {
    build: "nest build",
    start: "node dist/main.js",
    "start:dev": "nest start --watch",
    "migration:run": "typeorm-ts-node-commonjs -d src/data-source.ts migration:run",
    "migration:generate": "typeorm-ts-node-commonjs -d src/data-source.ts migration:generate"
  },
  dependencies,
  devDependencies
};

const tsconfig = {
  compilerOptions: {
    module: "commonjs",
    declaration: false,
    removeComments: false,
    emitDecoratorMetadata: true,
    experimentalDecorators: true,
    allowSyntheticDefaultImports: true,
   esModuleInterop: true,
    target: "ES2022",
    sourceMap: true,
    outDir: "./dist",
    baseUrl: "./",
    incremental: true,
    skipLibCheck: true,
    strictNullChecks: true,
    noImplicitAny: false,
    strictBindCallApply: false,
    forceConsistentCasingInFileNames: true,
    resolveJsonModule: true
  },
  include: ["src/**/*"],
  exclude: ["node_modules", "dist"]
};

const nestCli = {
  $schema: "https://json.schemastore.org/nest-cli",
  collection: "@nestjs/schematics",
  sourceRoot: "src",
  compilerOptions: { deleteOutDir: true, tsConfigPath: "tsconfig.json" }
};

fs.writeFileSync(path.join(__dirname, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
fs.writeFileSync(path.join(__dirname, "tsconfig.json"), JSON.stringify(tsconfig, null, 2) + "\n");
fs.writeFileSync(path.join(__dirname, "nest-cli.json"), JSON.stringify(nestCli, null, 2) + "\n");
console.log("готово: package.json, tsconfig.json, nest-cli.json");
