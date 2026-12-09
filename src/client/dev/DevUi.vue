<script setup lang="ts">
import { ref } from "vue";
import {
  KpBadge,
  KpButton,
  KpConfirmHost,
  KpEmptyState,
  KpInput,
  KpMetricCard,
  KpModal,
  KpPagination,
  KpSidebar,
  KpSparkline,
  KpTable,
  KpToastHost,
  confirmDialog,
  notify,
  type NavGroup,
} from "../ui";

const demoGroups: NavGroup[] = [
  {
    title: "Обзор",
    items: [
      { id: "dashboard", label: "Обзор", href: "/admin-vue/dashboard" },
      { id: "report", label: "Отчёт", href: "/admin-vue/report" },
    ],
  },
  {
    title: "Каталог",
    items: [
      { id: "managers", label: "Менеджеры", href: "/admin-vue/managers" },
      { id: "offers", label: "Спецпредложения", href: "/admin-vue/special-offers" },
    ],
  },
];

const email = ref("");
const emailError = ref("");
const modalOpen = ref(false);
const modalError = ref("");
const shown = ref(20);
const total = ref(21);
const loading = ref(false);

const tryLoadMore = (): void => {
  loading.value = true;
  setTimeout(() => {
    shown.value = Math.min(total.value, shown.value + 20);
    loading.value = false;
  }, 150);
};

const askConfirm = (): void => {
  void confirmDialog("Удалить учётку?", "Действие необратимо, журнал сохранит запись.", "Удалить").then((ok) =>
    notify(ok ? "Учётка удалена" : "Отменено", ok),
  );
};

const submitModal = (): void => {
  modalError.value = "Проверьте поля: компания обязательна";
};
</script>

<template>
  <div class="flex min-h-screen bg-base-200">
    <KpSidebar :groups="demoGroups" current="dashboard" />
    <main class="flex-1 space-y-8 p-8">
      <h1 class="text-2xl font-semibold text-ink">ui-kit — демонстрация</h1>

      <section class="space-y-4">
        <h2 class="text-lg font-medium text-ink">Кнопки</h2>
        <div class="flex flex-wrap items-center gap-3">
          <KpButton>Основная</KpButton>
          <KpButton variant="secondary">Вторичная</KpButton>
          <KpButton variant="danger">Удалить</KpButton>
          <KpButton size="small">Маленькая</KpButton>
          <KpButton :disabled="true">Недоступна</KpButton>
        </div>
      </section>

      <section class="max-w-sm space-y-4">
        <h2 class="text-lg font-medium text-ink">Поля</h2>
        <KpInput v-model="email" label="Почта" placeholder="name@skorozvon.ru" />
        <KpInput v-model="emailError" label="С ошибкой" error="Неверный формат почты" />
      </section>

      <section class="grid grid-cols-1 gap-4 md:grid-cols-3">
        <KpMetricCard label="КП за 30 дней" value="21" hint="реестр, все роли" />
        <KpMetricCard label="Наши" value="14" own hint="состав known" />
        <KpMetricCard label="Средний чек" value="84 500 ₽" />
      </section>

      <section class="rounded-none border border-base-300 bg-base-100 p-5">
        <h2 class="text-lg font-medium text-ink">Спарклайн</h2>
        <KpSparkline :points="[0, 1, 0, 2, 1, 3, 0, 2]" caption="период · максимум 3 в день" />
      </section>

      <section class="space-y-3">
        <h2 class="text-lg font-medium text-ink">Таблица</h2>
        <KpTable>
          <thead>
            <tr>
              <th>Компания</th>
              <th class="num">Сумма</th>
              <th>Статус</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>ООО «Пример»</td>
              <td class="num">120 000</td>
              <td><KpBadge text="Оплачено" tone="success" /></td>
            </tr>
            <tr>
              <td>ИП Смирнов</td>
              <td class="num">45 000</td>
              <td><KpBadge text="Отказ" tone="error" /></td>
            </tr>
          </tbody>
        </KpTable>
        <KpPagination :shown="shown" :total="total" :loading="loading" @more="tryLoadMore" />
      </section>

      <section class="space-y-3">
        <h2 class="text-lg font-medium text-ink">Пустое состояние и диалоги</h2>
        <KpEmptyState
          title="Рейтинг позиций пуст"
          text="Все КП реестра созданы через API без сохранённого состава."
          link-href="/admin-vue/report"
          link-label="Открыть реестр"
        />
        <div class="flex gap-3">
          <KpButton @click="modalOpen = true">Модалка с ошибкой</KpButton>
          <KpButton variant="secondary" @click="askConfirm">Подтверждение</KpButton>
          <KpButton variant="secondary" @click="notify('Скопировано в буфер', true)">Тост</KpButton>
        </div>
      </section>

      <KpModal :open="modalOpen" title="Новая учётка" :error="modalError" @close="modalOpen = false">
        <KpInput label="Компания" placeholder="ООО «Пример»" />
        <template #footer>
          <KpButton variant="secondary" @click="modalOpen = false">Отмена</KpButton>
          <KpButton @click="submitModal">Создать</KpButton>
        </template>
      </KpModal>
      <KpConfirmHost />
      <KpToastHost />
    </main>
  </div>
</template>
