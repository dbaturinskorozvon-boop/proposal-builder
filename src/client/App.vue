<script setup lang="ts">
/**
 * Витрина фазы 0: воркспейс собирается, тема Skorozvon применена, Nest раздаёт бандл.
 * Позже заменится роутером админки; здесь только проверка токенов и классов daisyUI в браузере.
 */
const metrics = [
  { label: "Генераций за 30 дней", value: "21", own: false },
  { label: "Сумма, 30 дней", value: "26 100 ₽", own: false },
  { label: "Средний чек", value: "26 100 ₽", own: true },
];
</script>

<template>
  <div class="min-h-screen bg-base-200 text-base-content">
    <header class="bg-ink-deep text-white">
      <div class="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div>
          <div class="text-xl font-bold text-brand">Скорозвон</div>
          <div class="text-sm text-white/60">Админка КП — Vue-воркспейс</div>
        </div>
        <span class="badge badge-outline badge-primary">фаза 0</span>
      </div>
    </header>

    <main class="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <section class="rounded-2xl bg-base-100 p-6 shadow-sm">
        <h1 class="text-2xl font-bold text-ink">Фронтенд на Vue 3 + Vite</h1>
        <p class="mt-2 max-w-2xl text-sm text-base-content/70">
          Tailwind 4 + daisyUI в фирменной теме Skorozvon: акцент #FF5F42, тёмный #0F344F, кнопки и поля rounded-full,
          карточки rounded-2xl. Nest раздаёт собранный бандл на маршруте /admin-vue.
        </p>
      </section>

      <section class="rounded-2xl bg-base-100 p-6 shadow-sm">
        <h2 class="text-lg font-semibold text-ink">Кнопки</h2>
        <div class="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" class="btn btn-primary">Залитая</button>
          <button type="button" class="btn btn-outline btn-primary">Контурная</button>
          <button type="button" class="btn btn-ghost">Ghost</button>
          <button type="button" class="btn btn-error btn-sm">Удалить</button>
        </div>
      </section>

      <section class="rounded-2xl bg-base-100 p-6 shadow-sm">
        <h2 class="text-lg font-semibold text-ink">Поля формы</h2>
        <div class="mt-3 grid gap-4 sm:grid-cols-3">
          <label class="flex flex-col gap-1 text-sm">
            Email
            <input type="email" class="input input-bordered" placeholder="name@skorozvon.ru" />
          </label>
          <label class="flex flex-col gap-1 text-sm">
            Направление
            <select class="select select-bordered">
              <option>КОР-2</option>
              <option>Дискавери</option>
            </select>
          </label>
          <label class="flex items-center gap-2 self-end text-sm">
            <input type="checkbox" class="checkbox" checked /> С допами
          </label>
        </div>
      </section>

      <section class="grid gap-4 sm:grid-cols-3">
        <div
          v-for="metric in metrics"
          :key="metric.label"
          class="rounded-2xl border p-4"
          :class="metric.own ? 'border-brand/30 bg-brand-soft' : 'border-base-300 bg-base-100'"
        >
          <div class="text-2xl font-bold" :class="metric.own ? 'text-brand' : 'text-ink'">
            {{ metric.value }}
          </div>
          <div class="mt-1 text-sm text-base-content/60">{{ metric.label }}</div>
        </div>
      </section>

      <section class="overflow-hidden rounded-2xl bg-base-100 shadow-sm">
        <table class="table">
          <thead>
            <tr class="bg-ink text-white">
              <th>Когда</th>
              <th>Кто</th>
              <th>Действие</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>08.12.2026, 17:28</td>
              <td>admin@skorozvon.ru</td>
              <td>сохранён справочник</td>
            </tr>
          </tbody>
        </table>
      </section>
    </main>
  </div>
</template>
