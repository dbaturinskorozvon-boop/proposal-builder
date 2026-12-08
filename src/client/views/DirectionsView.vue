<script setup lang="ts">
import { reactive, ref } from "vue";
import { useCatalog } from "../composables/use-catalog";
import { KpButton, KpModal, KpTable, confirmDialog } from "../ui";

/**
 * Направления: идентификатор задаётся при создании и не меняется — на него ссылаются менеджеры
 * и спецпредложения; правятся название и подпись. Удаление — с подтверждением и предупреждением.
 */
const { content, loading, error, saving, save } = useCatalog("правка направлений из админки");

const editorOpen = ref(false);
const editorIndex = ref<number | null>(null);
const editor = reactive({ id: "", name: "", label: "" });
const editorError = ref("");

const openCreate = (): void => {
  editorIndex.value = null;
  editor.id = "";
  editor.name = "";
  editor.label = "";
  editorError.value = "";
  editorOpen.value = true;
};

const openEdit = (index: number): void => {
  const row = content.value?.directions[index];
  if (!row) return;
  editorIndex.value = index;
  editor.id = row.id;
  editor.name = row.name;
  editor.label = row.label ?? "";
  editorError.value = "";
  editorOpen.value = true;
};

const submit = async (): Promise<void> => {
  if (!content.value) return;
  const id = editor.id.trim();
  const name = editor.name.trim();
  if (id === "" || name === "") {
    editorError.value = "Идентификатор и название обязательны";
    return;
  }
  if (editorIndex.value === null && content.value.directions.some((row) => row.id === id)) {
    editorError.value = "Такое направление уже есть";
    return;
  }
  const row = { id, name, label: editor.label || null };
  if (editorIndex.value === null) content.value.directions.push(row);
  else content.value.directions[editorIndex.value] = row;
  editorOpen.value = false;
  await save();
};

const remove = async (index: number): Promise<void> => {
  if (!content.value) return;
  const row = content.value.directions[index];
  const used = content.value.managers.some((manager) => manager.directions.includes(row.id));
  const ok = await confirmDialog(
    "Удалить направление",
    used
      ? `На «${row.name}» ссылаются менеджеры — после удаления ссылки станут пустыми. Удалить?`
      : `Удалить направление «${row.name}»?`,
    "Удалить",
  );
  if (!ok) return;
  content.value.directions.splice(index, 1);
  await save();
};
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between">
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <span v-else-if="loading" class="text-sm text-ink/75">Загружаем справочник…</span>
      <span v-else-if="content" class="text-sm text-ink/75">Направлений: {{ content.directions.length }}</span>
      <KpButton @click="openCreate"
        ><i class="fa-solid fa-compass mr-2" aria-hidden="true"></i>Добавить направление</KpButton
      >
    </div>

    <KpTable>
      <thead>
        <tr>
          <th>Идентификатор</th>
          <th>Название</th>
          <th>Подпись</th>
          <th><span class="sr-only">Управление</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in content?.directions ?? []" :key="row.id">
          <td class="font-mono text-xs">{{ row.id }}</td>
          <td>{{ row.name }}</td>
          <td>{{ row.label ?? "—" }}</td>
          <td class="whitespace-nowrap text-right">
            <KpButton variant="secondary" size="small" @click="openEdit(index)"
              ><i class="fa-solid fa-pen mr-2" aria-hidden="true"></i>Правка</KpButton
            >
            <KpButton variant="danger" size="small" class="ml-2" @click="remove(index)"
              ><i class="fa-solid fa-trash-can mr-2" aria-hidden="true"></i>Удалить</KpButton
            >
          </td>
        </tr>
      </tbody>
    </KpTable>

    <KpModal
      :open="editorOpen"
      :title="editorIndex === null ? 'Новое направление' : 'Направление'"
      :error="editorError"
      @close="editorOpen = false"
    >
      <form class="space-y-4" @submit.prevent="submit">
        <label class="flex flex-col gap-1 text-sm">
          Идентификатор (латиницей)
          <input
            v-model="editor.id"
            type="text"
            required
            :disabled="editorIndex !== null"
            class="input input-bordered h-10 rounded-full"
          />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Название
          <input v-model="editor.name" type="text" required class="input input-bordered h-10 rounded-full" />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Подпись для карточек
          <input v-model="editor.label" type="text" class="input input-bordered h-10 rounded-full" />
        </label>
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
