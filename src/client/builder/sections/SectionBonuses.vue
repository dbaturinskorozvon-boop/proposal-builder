<script setup lang="ts">
/** Раздел 9: бонусы — список из справочника, отфильтрованный по направлению менеджера. */
import { computed } from "vue";
import { builderState, content, toggleInList } from "../state";
import { bonusGlyph } from "../../ui/bonus-icons";

const toggleBonus = (id: string): void => {
  builderState.meta.bonuses = toggleInList(builderState.meta.bonuses, id);
};

const bonuses = computed(() =>
  (content.value?.bonuses ?? []).filter(
    (bonus) =>
      !builderState.meta.departmentKey ||
      bonus.directions.length === 0 ||
      bonus.directions.includes(builderState.meta.departmentKey),
  ),
);
</script>

<template>
  <section
    class="mt-5 border-t border-base-300 pt-5 first:mt-0 first:border-t-0 first:pt-0 [&>h2]:text-base [&>h2]:font-bold [&>h2]:text-ink"
  >
    <h2>9. Бонусы</h2>
    <div class="mt-4 space-y-2">
      <label v-for="bonus in bonuses" :key="bonus.id" class="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          class="kp-check"
          :checked="builderState.meta.bonuses.includes(bonus.id)"
          @change="toggleBonus(bonus.id)"
        />
        <i class="fa-solid text-brand" :class="bonusGlyph(bonus.icon)" aria-hidden="true"></i>
        {{ bonus.title }}
      </label>
      <p v-if="bonuses.length === 0" class="text-sm text-ink/75">Для направления бонусов нет</p>
    </div>
  </section>
</template>
