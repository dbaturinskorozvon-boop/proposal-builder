<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { createUser, listUsers, resetPassword, unlockUser, updateUser, type UserRole } from "../api/services/users";
import type { SessionUserJson } from "@shared/contracts/session.shape";
import { roles } from "@shared/contracts/users.shape";
import { KpBadge, KpButton, KpIconButton, KpModal, KpTable, confirmDialog, notify } from "../ui";
import { formatDateTime, normalizeEmail } from "../format";

/**
 * Учётки: список, создание и правка в модалках, сброс пароля с однократным показом и копированием,
 * разблокировка. Пароль серверный: клиент показывает его один раз и никуда не пишет.
 */
const rows = ref<SessionUserJson[]>([]);
const loading = ref(true);
const error = ref("");

const roleLabels: Record<string, string> = { superadmin: "Суперадмин", rop: "РОП", manager: "Менеджер" };
const departmentNames: Record<string, string> = {
  kor2: "КОР-2",
  discovery: "Дискавери",
  active: "Активные",
  service: "Сервис",
};

const load = async (): Promise<void> => {
  loading.value = true;
  error.value = "";
  try {
    rows.value = (await listUsers()).rows;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "Не удалось загрузить учётки";
  } finally {
    loading.value = false;
  }
};

onMounted(load);

/* --- модалка создания и правки --- */
const editorOpen = ref(false);
const editingId = ref<number | null>(null);
const editor = reactive({
  email: "",
  fullName: "",
  role: "manager" as UserRole,
  departments: [] as string[],
  isActive: true,
});
const editorError = ref("");
const editorBusy = ref(false);

const openCreate = (): void => {
  editingId.value = null;
  editor.email = "";
  editor.fullName = "";
  editor.role = "manager";
  editor.departments = [];
  editor.isActive = true;
  editorError.value = "";
  editorOpen.value = true;
};

const openEdit = (row: SessionUserJson): void => {
  editingId.value = row.id;
  editor.email = row.email;
  editor.fullName = row.fullName ?? "";
  editor.role = (row.role as UserRole | null) ?? "manager";
  editor.departments = [...row.departments];
  editor.isActive = row.isActive;
  editorError.value = "";
  editorOpen.value = true;
};

const toggleDepartment = (key: string): void => {
  const index = editor.departments.indexOf(key);
  if (index === -1) editor.departments.push(key);
  else editor.departments.splice(index, 1);
};

const submitEditor = async (): Promise<void> => {
  editorBusy.value = true;
  editorError.value = "";
  try {
    if (editingId.value === null) {
      const created = await createUser({
        email: editor.email,
        fullName: editor.fullName,
        role: editor.role,
        departments: editor.departments,
      });
      if ("password" in created && created.password) {
        issued.value = { email: editor.email, password: created.password, generated: "generated" in created };
        issuedOpen.value = true;
      }
    } else {
      await updateUser(editingId.value, {
        fullName: editor.fullName,
        role: editor.role,
        departments: editor.departments,
        isActive: editor.isActive,
      });
    }
    editorOpen.value = false;
    notify(editingId.value === null ? "Учётка создана" : "Учётка обновлена", true);
    await load();
  } catch (cause) {
    editorError.value = cause instanceof Error ? cause.message : "Не удалось сохранить учётку";
  } finally {
    editorBusy.value = false;
  }
};

/* --- однократный показ пароля --- */
const issuedOpen = ref(false);
const issued = ref<{ email: string; password: string; generated: boolean } | null>(null);
const copyPassword = async (): Promise<void> => {
  if (!issued.value) return;
  await navigator.clipboard.writeText(issued.value.password);
  notify("Пароль скопирован", true);
};

const requestReset = async (row: SessionUserJson): Promise<void> => {
  const ok = await confirmDialog(
    "Сбросить пароль",
    `Сгенерировать новый пароль для ${row.email}? Текущий перестанет работать.`,
    "Сбросить",
  );
  if (!ok) return;
  try {
    const result = await resetPassword(row.id);
    issued.value = { email: row.email, password: result.password, generated: result.generated };
    issuedOpen.value = true;
    await load();
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : "Не удалось сбросить пароль", false);
  }
};

const requestUnlock = async (row: SessionUserJson): Promise<void> => {
  try {
    await unlockUser(row.id);
    notify("Вход разблокирован", true);
    await load();
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : "Не удалось разблокировать", false);
  }
};

const toggleActive = async (row: SessionUserJson): Promise<void> => {
  try {
    await updateUser(row.id, { isActive: !row.isActive });
    await load();
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : "Не удалось изменить учётку", false);
  }
};
</script>

<template>
  <section class="space-y-4">
    <div class="flex items-center justify-between">
      <p v-if="error" role="alert" class="text-sm text-error">{{ error }}</p>
      <span v-else-if="loading" class="text-sm text-ink/75">Загружаем учётки…</span>
      <span v-else class="text-sm text-ink/75">Учёток: {{ rows.length }}</span>
      <KpButton @click="openCreate"
        ><i class="fa-solid fa-user-plus mr-2" aria-hidden="true"></i>Создать учётку</KpButton
      >
    </div>

    <KpTable :loading="loading">
      <thead>
        <tr>
          <th>Почта</th>
          <th>Имя</th>
          <th>Роль</th>
          <th>Отделы</th>
          <th>Активна</th>
          <th>Состояние</th>
          <th>Действия</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id">
          <td>{{ row.email }}</td>
          <td>{{ row.fullName }}</td>
          <td><KpBadge :text="roleLabels[row.role] ?? row.role" /></td>
          <td>{{ row.departments.map((key) => departmentNames[key] ?? key).join(", ") || "—" }}</td>
          <td><KpBadge :text="row.isActive ? 'да' : 'нет'" :tone="row.isActive ? 'success' : 'error'" /></td>
          <td class="text-sm">
            <KpBadge v-if="row.mustChangePassword" text="смена пароля" tone="warning" />
            <KpBadge v-else-if="row.lockedUntil" text="заблокирована" tone="error" />
            <span v-else class="text-ink/75">—</span>
            <p v-if="row.lastLoginAt" class="mt-1 text-xs text-ink/75">вход {{ formatDateTime(row.lastLoginAt) }}</p>
          </td>
          <td class="whitespace-nowrap">
            <span class="inline-flex items-center gap-2">
              <KpIconButton label="Правка" icon="fa-pen" @click="openEdit(row)" />
              <KpIconButton label="Сбросить пароль" icon="fa-key" @click="requestReset(row)" />
              <KpIconButton
                v-if="row.lockedUntil"
                label="Разблокировать"
                icon="fa-lock-open"
                @click="requestUnlock(row)"
              />
              <KpIconButton
                :label="row.isActive ? 'Выключить' : 'Включить'"
                icon="fa-power-off"
                @click="toggleActive(row)"
              />
            </span>
          </td>
        </tr>
      </tbody>
    </KpTable>

    <KpModal :open="editorOpen" :title="editingId === null ? 'Новая учётка' : 'Учётка'" @close="editorOpen = false">
      <form class="space-y-4" @submit.prevent="submitEditor">
        <label class="flex flex-col gap-1 text-sm">
          Почта
          <input
            v-model="editor.email"
            type="email"
            required
            placeholder="name@skorozvon.ru"
            :disabled="editingId !== null"
            class="input input-bordered h-10"
            @blur="editor.email = normalizeEmail(editor.email)"
          />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Имя
          <input v-model="editor.fullName" type="text" class="input input-bordered h-10" />
        </label>
        <label class="flex flex-col gap-1 text-sm">
          Роль
          <select v-model="editor.role" class="select select-bordered h-10 focus:outline-none">
            <option v-for="role in roles" :key="role" :value="role">{{ roleLabels[role] ?? role }}</option>
          </select>
        </label>
        <fieldset class="flex flex-wrap gap-3">
          <legend class="text-sm text-ink/70">Отделы</legend>
          <label
            v-for="(name, key) in departmentNames"
            :key="key"
            class="flex cursor-pointer items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              class="kp-check"
              :checked="editor.departments.includes(key)"
              @change="toggleDepartment(key)"
            />
            {{ name }}
          </label>
        </fieldset>
        <p v-if="editorError" role="alert" class="text-sm text-error">{{ editorError }}</p>
        <div class="flex justify-end gap-2">
          <KpButton variant="secondary" @click="editorOpen = false"
            ><i class="fa-solid fa-xmark mr-2" aria-hidden="true"></i>Отмена</KpButton
          >
          <KpButton type="submit" :disabled="editorBusy"
            ><i class="fa-solid fa-floppy-disk mr-2" aria-hidden="true"></i>Сохранить</KpButton
          >
        </div>
      </form>
    </KpModal>

    <KpModal :open="issuedOpen" title="Пароль учётки" @close="issuedOpen = false">
      <div v-if="issued" class="space-y-4">
        <p class="text-sm text-ink/70">{{ issued.email }} — пароль показывается один раз, скопируйте его сейчас.</p>
        <p class="bg-base-200 p-3 font-mono text-base">{{ issued.password }}</p>
        <div class="flex justify-end">
          <KpButton @click="copyPassword"><i class="fa-solid fa-copy mr-2" aria-hidden="true"></i>Скопировать</KpButton>
        </div>
      </div>
    </KpModal>
  </section>
</template>
