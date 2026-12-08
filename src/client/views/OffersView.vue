<script setup lang="ts">
import { reactive, ref } from "vue";
import { useCatalog } from "../composables/use-catalog";
import { KpButton, KpModal, KpTable, confirmDialog } from "../ui";

/**
 * Спецпредложения: заголовок, описание, направления и вложенные бонусы. Бонусы правятся
 * списком строк (заголовок, вступление, пункты по строке) — структура сохраняется как есть.
 */
const { content, loading, error, saving, save } = useCatalog("правка спецпредложений из админки");

const directionNames = (): Record<string, string> =>
  Object.fromEntries((content.value?.directions ?? []).map((row) => [row.id, row.name]));

const editorOpen = ref(false);
const editorIndex = ref<number | null>(null);
const editor = reactive({
  id: "",
  title: "",
  description: "",
  directions: [] as string[],
  bonuses: [] as { title: string; intro: string; items: string[] }[],
});
const editorError = ref("");

const openCreate = (): void => {
  editorIndex.value = null;
  editor.id = "";
  editor.title = "";
  editor.description = "";
  editor.directions = [];
  editor.bonuses = [];
  editorError.value = "";
  editorOpen.value = true;
};

const openEdit = (index: number): void => {
  const row = content.value?.specialOffers[index];
  if (!row) return;
  editorIndex.value = index;
  editor.id = row.id;
  editor.title = row.title;
  editor.description = row.description ?? "";
  editor.directions = [...row.directions];
  editor.bonuses = row.bonuses.map((bonus) => ({
    title: bonus.title,
    intro: bonus.intro ?? "",
    items: [...bonus.items],
  }));
  editorError.value = "";
  editorOpen.value = true;
};

const toggleDirection = (key: string): void => {
  const index = editor.directions.indexOf(key);
  if (index === -1) editor.directions.push(key);
  else editor.directions.splice(index, 1);
};

const addBonus = (): void => {
  editor.bonuses.push({ title: "", intro: "", items: [] });
};

const removeBonus = (index: number): void => {
  editor.bonuses.splice(index, 1);
};

const submit = async (): Promise<void> => {
  if (!content.value) return;
  if (editor.title.trim() === "") {
    editorError.value = "Заголовок спецпредложения обязателен";
    return;
  }
  const id = editor.id.trim() || `so-${Date.now()}`;
  const row = {
    id,
    title: editor.title.trim(),
    description: editor.description || null,
    directions: editor.directions,
    bonuses: editor.bonuses
      .filter((bonus) => bonus.title.trim() !== "")
      .map((bonus) => ({
        title: bonus.title.trim(),
        intro: bonus.intro || null,
        items: bonus.items.map((line) => line.trim()).filter((line) => line !== ""),
      })),
  };
  if (editorIndex.value === null) content.value.specialOffers.push(row);
  else content.value.specialOffers[editorIndex.value] = row;
  editorOpen.value = false;
  await save();
};

const remove = async (index: number): Promise<void> => {
  if (!content.value) return;
  const row = content.value.specialOffers[index];
  const ok = await confirmDialog("Удалить спецпредложение", `Удалить «${row.title}»?`, "Удалить");
  if (!ok) return;
  content.value.specialOffers.splice(index, 1);
  await save();
};

const itemsText = (items: string[]): string => items.join("\n");
const parseItems = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between">
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <span v-else-if="loading" class="text-sm text-ink/75">Загружаем справочник…</span>
      <span v-else-if="content" class="text-sm text-ink/75">Спецпредложений: {{ content.specialOffers.length }}</span>
      <KpButton @click="openCreate"
        ><i class="fa-solid fa-tags mr-2" aria-hidden="true"></i>Добавить спецпредложение</KpButton
      >
    </div>

    <KpTable>
      <thead>
        <tr>
          <th>Заголовок</th>
          <th>Описание</th>
          <th>Направления</th>
          <th class="num">Бонусов</th>
          <th><span class="sr-only">Управление</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in content?.specialOffers ?? []" :key="row.id">
          <td>{{ row.title }}</td>
          <td class="max-w-md text-sm text-ink/70">{{ row.description ?? "—" }}</td>
          <td>{{ row.directions.map((key) => directionNames()[key] ?? key).join(", ") || "—" }}</td>
          <td class="num">{{ row.bonuses.length }}</td>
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
      :title="editorIndex === null ? 'Новое спецпредложение' : 'Спецпредложение'"
      :error="editorError"
      @close="editorOpen = false"
    >
      <form class="space-y-4" @submit.prevent="submit">
        <label class="flex flex-col gap-1 text-sm">
          Заголовок
          <input v-model="editor.title" type="text" required class="input input-bordered h-10 rounded-full" />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Описание
          <textarea v-model="editor.description" rows="3" class="textarea textarea-bordered rounded-2xl"></textarea>
        </label>
        <fieldset class="flex flex-wrap gap-3">
          <legend class="text-sm text-ink/70">Направления</legend>
          <label v-for="row in content?.directions ?? []" :key="row.id" class="flex items-center gap-2 text-sm">
            <input type="checkbox" :checked="editor.directions.includes(row.id)" @change="toggleDirection(row.id)" />
            {{ row.name }}
          </label>
        </fieldset>
        <div class="space-y-3">
          <p class="text-sm font-semibold text-ink">Бонусы</p>
          <div
            v-for="(bonus, bonusIndex) in editor.bonuses"
            :key="bonusIndex"
            class="space-y-2 rounded-2xl bg-base-200 p-3"
          >
            <input
              v-model="bonus.title"
              type="text"
              placeholder="Заголовок бонуса"
              class="input input-bordered h-10 w-full rounded-full"
            />
            <textarea
              v-model="bonus.intro"
              rows="2"
              placeholder="Вступление"
              class="textarea textarea-bordered w-full rounded-2xl"
            ></textarea>
            <textarea
              :value="itemsText(bonus.items)"
              rows="3"
              placeholder="Пункты, по одному в строке"
              class="textarea textarea-bordered w-full rounded-2xl"
              @input="bonus.items = parseItems(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
            <KpButton variant="danger" size="small" @click="removeBonus(bonusIndex)"
              ><i class="fa-solid fa-minus mr-2" aria-hidden="true"></i>Убрать бонус</KpButton
            >
          </div>
          <KpButton variant="secondary" size="small" @click="addBonus"
            ><i class="fa-solid fa-plus mr-2" aria-hidden="true"></i>Добавить бонус</KpButton
          >
        </div>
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
