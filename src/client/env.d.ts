/// <reference types="vite/client" />

declare module "*.vue" {
  import type { DefineComponent } from "vue";
  const component: DefineComponent<Record<string, never>, Record<string, never>, unknown>;
  export default component;
}

//svg-ассеты бренда импортируются как URL сборки (vite отдаёт их из public/vue/assets)
declare module "*.svg" {
  const url: string;
  export default url;
}
