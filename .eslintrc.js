module.exports = {
  parser: "@typescript-eslint/parser",
  parserOptions: {
    project: "tsconfig.json",
    tsconfigRootDir: __dirname,
    sourceType: "module",
  },
  plugins: ["@typescript-eslint/eslint-plugin"],
  extends: ["plugin:@typescript-eslint/recommended", "plugin:prettier/recommended"],
  root: true,
  env: { node: true, jest: true },
  ignorePatterns: [".eslintrc.js", "public/vue/**"],
  rules: {
    "@typescript-eslint/interface-name-prefix": "off",
    "@typescript-eslint/explicit-function-return-type": "off",
    "@typescript-eslint/explicit-module-boundary-types": "off",
    "@typescript-eslint/no-explicit-any": "off",
  },
  overrides: [
    {
      // Клиентские .ts живут в своём tsconfig (baseUrl ../.., paths @//@shared//@models);
      // серверный tsconfig их исключает, поэтому type-aware правила берут клиентский проект.
      files: ["src/client/**/*.ts"],
      env: { browser: true },
      parserOptions: {
        project: "src/client/tsconfig.json",
        tsconfigRootDir: __dirname,
        sourceType: "module",
      },
    },
    {
      // .vue: vue-eslint-parser, внутри <script lang="ts"> — @typescript-eslint/parser.
      files: ["src/client/**/*.vue"],
      parser: "vue-eslint-parser",
      parserOptions: {
        parser: "@typescript-eslint/parser",
        extraFileExtensions: [".vue"],
        project: "src/client/tsconfig.json",
        tsconfigRootDir: __dirname,
        sourceType: "module",
        ecmaVersion: 2022,
      },
      plugins: ["vue"],
      env: { browser: true },
      extends: ["plugin:vue/vue3-essential", "plugin:prettier/recommended"],
      rules: {
        "@typescript-eslint/interface-name-prefix": "off",
        "@typescript-eslint/explicit-function-return-type": "off",
        "@typescript-eslint/explicit-module-boundary-types": "off",
        "@typescript-eslint/no-explicit-any": "off",
      },
    },
  ],
};
