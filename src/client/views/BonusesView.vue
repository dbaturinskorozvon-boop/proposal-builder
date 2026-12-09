<script setup lang="ts">
import { reactive, ref } from "vue";
import { useCatalog } from "../composables/use-catalog";
import { KpButton, KpIconButton, KpModal, KpTable, confirmDialog } from "../ui";
import { BONUS_ICON_CHOICES, bonusGlyph } from "../ui/bonus-icons";

/**
 * Бонусы справочника: иконка, заголовок, описание и направления. Правка — модалка поверх
 * живого справочника; сохранение целиком с sha версии.
 */
const { content, loading, error, saving, save } = useCatalog("правка бонусов из админки");

const directionNames = (): Record<string, string> =>
  Object.fromEntries((content.value?.directions ?? []).map((row) => [row.id, row.name]));

const editorOpen = ref(false);
const editorIndex = ref<number | null>(null);
const editor = reactive({ id: "", icon: "", title: "", description: "", directions: [] as string[] });
const editorError = ref("");

const openCreate = (): void => {
  editorIndex.value = null;
  editor.id = "";
  editor.icon = "";
  editor.title = "";
  editor.description = "";
  editor.directions = [];
  editorError.value = "";
  editorOpen.value = true;
};

const openEdit = (index: number): void => {
  const row = content.value?.bonuses[index];
  if (!row) return;
  editorIndex.value = index;
  editor.id = row.id;
  editor.icon = row.icon ?? "";
  editor.title = row.title;
  editor.description = row.description ?? "";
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
  if (editor.title.trim() === "") {
    editorError.value = "Заголовок бонуса обязателен";
    return;
  }
  const id = editor.id.trim() || `b-${Date.now()}`;
  const row = {
    id,
    icon: editor.icon || null,
    title: editor.title.trim(),
    description: editor.description || null,
    directions: editor.directions,
  };
  if (editorIndex.value === null) content.value.bonuses.push(row);
  else content.value.bonuses[editorIndex.value] = row;
  editorOpen.value = false;
  await save();
};

const remove = async (index: number): Promise<void> => {
  if (!content.value) return;
  const row = content.value.bonuses[index];
  const ok = await confirmDialog("Удалить бонус", `Удалить бонус «${row.title}»?`, "Удалить");
  if (!ok) return;
  content.value.bonuses.splice(index, 1);
  await save();
};
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between">
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <span v-else-if="loading" class="text-sm text-ink/75">Загружаем справочник…</span>
      <span v-else-if="content" class="text-sm text-ink/75">Бонусов: {{ content.bonuses.length }}</span>
      <KpButton @click="openCreate"><i class="fa-solid fa-gift mr-2" aria-hidden="true"></i>Добавить бонус</KpButton>
    </div>

    <KpTable :loading="loading">
      <thead>
        <tr>
          <th><span class="sr-only">Управление</span></th>
          <th>Заголовок</th>
          <th>Описание</th>
          <th>Направления</th>
          <th><span class="sr-only">Управление</span></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, index) in content?.bonuses ?? []" :key="row.id">
          <td class="w-14">
            <span class="inline-flex h-9 w-9 items-center justify-center bg-brand-50 text-brand">
              <i class="fa-solid text-sm" :class="bonusGlyph(row.icon)" aria-hidden="true"></i>
            </span>
          </td>
          <td>{{ row.title }}</td>
          <td class="max-w-md text-sm text-ink/70">{{ row.description ?? "—" }}</td>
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
      :title="editorIndex === null ? 'Новый бонус' : 'Бонус'"
      :error="editorError"
      @close="editorOpen = false"
    >
      <form class="space-y-4" @submit.prevent="submit">
        <div class="flex flex-col gap-2">
          <p class="text-sm">Иконка бонуса</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="icon in BONUS_ICON_CHOICES"
              :key="icon"
              type="button"
              :aria-label="icon"
              class="flex size-9 cursor-pointer items-center justify-center border text-sm transition-colors"
              :class="
                editor.icon === icon
                  ? 'border-brand bg-brand/10 text-brand'
                  : 'border-base-300 text-ink-mute hover:border-ink/40 hover:text-ink'
              "
              @click="editor.icon = icon"
            >
              <i class="fa-solid" :class="icon" aria-hidden="true"></i>
            </button>
          </div>
          <p class="text-xs text-ink-mute">
            Глифы FontAwesome — в списке и в КП бонус рисуется тем же значком; выбранная иконка подсвечена.
          </p>
        </div>
        <label class="flex flex-col gap-1 text-sm">
          Заголовок
          <input v-model="editor.title" type="text" required class="input input-bordered h-10" />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Описание
          <textarea v-model="editor.description" rows="3" class="textarea textarea-bordered"></textarea>
        </label>
        <fieldset class="flex flex-wrap gap-3">
          <legend class="text-sm text-ink/70">Направления</legend>
          <label v-for="row in content?.directions ?? []" :key="row.id" class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              class="kp-check cursor-pointer"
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
