<script setup lang="ts">
import { reactive, ref } from "vue";
import { useCatalog } from "../composables/use-catalog";
import { KpButton, KpIconButton, KpModal, KpTable, confirmDialog } from "../ui";
import { maskPhone, normalizeEmail } from "../format";

/**
 * Каталог менеджеров: таблица и правка в модалке, сохранение — целиком справочник с sha версии.
 * Направления берём из самого справочника, чтобы список не разъезжался с данными.
 */
const { content, loading, error, saving, save } = useCatalog("правка менеджеров из админки");

const directionNames = (): Record<string, string> =>
  Object.fromEntries((content.value?.directions ?? []).map((row) => [row.id, row.name]));

const editorOpen = ref(false);
const editorIndex = ref<number | null>(null);
const editor = reactive({
  name: "",
  email: "",
  phone: "",
  telegram: "",
  directions: [] as string[],
});
const editorError = ref("");

const openCreate = (): void => {
  editorIndex.value = null;
  editor.name = "";
  editor.email = "";
  editor.phone = "";
  editor.telegram = "";
  editor.directions = [];
  editorError.value = "";
  editorOpen.value = true;
};

const openEdit = (index: number): void => {
  const row = content.value?.managers[index];
  if (!row) return;
  editorIndex.value = index;
  editor.name = row.name;
  editor.email = row.email ?? "";
  editor.phone = row.phone ?? "";
  editor.telegram = row.telegram ?? "";
  editor.directions = [...row.directions];
  editorError.value = "";
  editorOpen.value = true;
};

const toggleDirection = (key: string): void => {
  const index = editor.directions.indexOf(key);
  if (index === -1) editor.directions.push(key);
  else editor.directions.splice(index, 1);
};

const submit = async (): Promise<void> => {
  if (!content.value) return;
  if (editor.name.trim() === "") {
    editorError.value = "Имя менеджера обязательно";
    return;
  }
  const nextId =
    editorIndex.value === null
      ? Math.max(0, ...content.value.managers.map((row) => row.id)) + 1
      : content.value.managers[editorIndex.value].id;
  const row = {
    id: nextId,
    name: editor.name.trim(),
    email: editor.email || null,
    phone: editor.phone || null,
    telegram: editor.telegram || null,
    max: content.value.managers[editorIndex.value ?? -1]?.max ?? null,
    photo: content.value.managers[editorIndex.value ?? -1]?.photo ?? null,
    directions: editor.directions,
  };
  if (editorIndex.value === null) content.value.managers.push(row);
  else content.value.managers[editorIndex.value] = row;
  editorOpen.value = false;
  await save();
};

const remove = async (index: number): Promise<void> => {
  if (!content.value) return;
  const row = content.value.managers[index];
  const ok = await confirmDialog("Удалить менеджера", `Удалить ${row.name} из справочника?`, "Удалить");
  if (!ok) return;
  content.value.managers.splice(index, 1);
  await save();
};
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between">
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <span v-else-if="loading" class="text-sm text-ink/75">Загружаем справочник…</span>
      <span v-else-if="content" class="text-sm text-ink/75">Менеджеров: {{ content.managers.length }}</span>
      <KpButton @click="openCreate"
        ><i class="fa-solid fa-user-plus mr-2" aria-hidden="true"></i>Добавить менеджера</KpButton
      >
    </div>

    <KpTable :loading="loading">
      <thead>
        <tr>
          <th>Имя</th>
          <th>Почта</th>
          <th>Телефон</th>
          <th>Telegram</th>
          <th>Направления</th>
          <th><span class="sr-only">Управление</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in content?.managers ?? []" :key="row.id">
          <td>{{ row.name }}</td>
          <td>{{ row.email ?? "—" }}</td>
          <td>{{ row.phone ?? "—" }}</td>
          <td>{{ row.telegram ?? "—" }}</td>
          <td>{{ row.directions.map((key) => directionNames()[key] ?? key).join(", ") || "—" }}</td>
          <td class="whitespace-nowrap text-right">
            <span class="inline-flex items-center gap-2">
              <KpIconButton label="Правка" icon="fa-pen" @click="openEdit(index)" />
              <KpIconButton label="Удалить" icon="fa-trash-can" danger @click="remove(index)" />
            </span>
          </td>
        </tr>
      </tbody>
    </KpTable>

    <KpModal
      :open="editorOpen"
      :title="editorIndex === null ? 'Новый менеджер' : 'Менеджер'"
      :error="editorError"
      @close="editorOpen = false"
    >
      <form class="space-y-4" @submit.prevent="submit">
        <label class="flex flex-col gap-1 text-sm">
          Имя
          <input v-model="editor.name" type="text" required class="input input-bordered h-10" />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Почта
          <input
            v-model="editor.email"
            type="email"
            placeholder="name@skorozvon.ru"
            class="input input-bordered h-10"
            @blur="editor.email = normalizeEmail(editor.email)"
          />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Телефон
          <input
            :value="editor.phone"
            type="text"
            inputmode="tel"
            placeholder="+7 (999) 123-45-67"
            class="input input-bordered h-10"
            @input="editor.phone = maskPhone(($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Telegram
          <input v-model="editor.telegram" type="text" class="input input-bordered h-10" />
        </label>
        <fieldset class="flex flex-wrap gap-3">
          <legend class="text-sm text-ink/70">Направления</legend>
          <label
            v-for="row in content?.directions ?? []"
            :key="row.id"
            class="flex cursor-pointer items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              class="kp-check"
              :checked="editor.directions.includes(row.id)"
              @change="toggleDirection(row.id)"
            />
            {{ row.name }}
          </label>
        </fieldset>
        <div class="flex justify-end gap-2">
          <KpButton variant="secondary" @click="editorOpen = false"
            ><i class="fa-solid fa-xmark mr-2" aria-hidden="true"></i>Отмена</KpButton
          >
          <KpButton type="submit" :disabled="saving"
            ><i class="fa-solid fa-floppy-disk mr-2" aria-hidden="true"></i>Сохранить</KpButton
          >
        </div>
      </form>
    </KpModal>
  </section>
</template>
