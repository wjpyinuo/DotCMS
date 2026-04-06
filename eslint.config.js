import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/", "admin/", "node_modules/", "templates/", "uploads/"],
  },
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
      },
      parserOptions: {
        ecmaVersion: "latest",
        sourceType: "module",
      },
    },
    rules: {
      // 允许 any 类型（渐进迁移时必要的）
      "@typescript-eslint/no-explicit-any": "warn",
      // 允许空函数
      "@typescript-eslint/no-empty-function": "warn",
      // 要求显式返回类型
      "@typescript-eslint/explicit-function-return-type": "off",
      // 未使用变量警告而非错误
      "@typescript-eslint/no-unused-vars": ["warn", {
        argsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
      }],
      // 禁止 console.log（允许 warn/error）
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },
);
