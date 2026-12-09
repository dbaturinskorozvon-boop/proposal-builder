<script setup lang="ts">
/** Раздел 1 конструктора КП: менеджер, клиент, сделка; для вкладок Дискавери/Сервисные — свои менеджер, клиент и даты. */
import { builderState, content } from "../state";
import { KpDateField } from "../../ui";

const pickManager = (name: string): void => {
  const manager = content.value?.managers.find((row) => row.name === name);
  builderState.meta.managerName = name;
  builderState.meta.managerId = manager ? String(manager.id) : "";
  builderState.meta.departmentKey = manager?.directions[0] ?? "";
};
</script>

<template>
  <section
    class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>1. Менеджер и клиент</h2>
    <div class="mt-4 grid gap-3 grid-cols-1">
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Менеджер
        <select
          :value="builderState.meta.managerName"
          class="select select-bordered h-9 focus:outline-none"
          @change="pickManager(($event.target as HTMLSelectElement).value)"
        >
          <option value="">Не указан</option>
          <option v-for="row in content?.managers ?? []" :key="row.id" :value="row.name">{{ row.name }}</option>
        </select>
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Клиент
        <input v-model="builderState.meta.company" type="text" placeholder="ИП Василек" class="input h-9" />
      </label>
      <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
        Сделка в amoCRM (ссылка)
        <input
          v-model="builderState.meta.dealUrl"
          type="text"
          placeholder="https://skorozvon.amocrm.ru/leads/detail/123456"
          class="input h-9"
        />
        <span class="text-xs text-ink-mute normal-case tracking-normal"
          >Ссылка из карточки сделки — по ней реестр узнаёт сделку и не столкнётся две.</span
        >
      </label>
      <template v-if="builderState.meta.proposalType === 'discovery'">
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Менеджер
          <select v-model="builderState.meta.discoveryManager" class="select select-bordered h-9 focus:outline-none">
            <option value="">Не указан</option>
            <option v-for="row in content?.managers ?? []" :key="row.id" :value="row.name">
              {{ row.name }}
            </option>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Клиент
          <input v-model="builderState.meta.discoveryClientName" type="text" class="input h-9" />
        </label>
        <KpDateField v-model="builderState.meta.discoveryProposalDate" label="Дата КП" />
        <KpDateField v-model="builderState.meta.discoveryValidUntil" label="Действительно до" />
      </template>
      <template v-if="builderState.meta.proposalType === 'service'">
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Менеджер
          <select v-model="builderState.meta.serviceManager" class="select select-bordered h-9 focus:outline-none">
            <option value="">Не указан</option>
            <option v-for="row in content?.managers ?? []" :key="row.id" :value="row.name">
              {{ row.name }}
            </option>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          Клиент
          <input v-model="builderState.meta.serviceClientName" type="text" class="input h-9" />
        </label>
        <label class="flex flex-col gap-1 text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">
          ID клиента
          <input
            v-model="builderState.meta.serviceClientId"
            type="text"
            placeholder="например, 12345"
            class="input h-9"
          />
        </label>
        <KpDateField v-model="builderState.meta.serviceProposalDate" label="Дата КП" />
        <KpDateField v-model="builderState.meta.serviceValidUntil" label="Действительно до" />
      </template>
      <KpDateField v-model="builderState.meta.createdAt" label="Дата создания" />
      <KpDateField v-model="builderState.meta.validUntil" label="Действует до" />
    </div>
  </section>
</template>
