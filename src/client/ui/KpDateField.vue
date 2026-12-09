<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";

/**
 * Поле даты бренда вместо нативного input[type=date]: нативный календарь WebKit/Chromium
 * живёт вне CSS (синее выделение, белая панель) и выбивается из дизайна. Здесь — та же
 * «таблетка» из темы и календарь на токенах бренда: прямая карточка, день — прямая плитка,
 * выбранный — brand, сегодня — чернильный контур. Поповер свой: якорь — само поле,
 * закрывается кликом снаружи и Esc (без библиотечной позиционки).
 *
 * Значение — строка YYYY-MM-DD (как у server-фильтров); показ — DD.MM.YYYY.
 */
const props = withDefaults(defineProps<{ modelValue: string; label?: string; placeholder?: string }>(), {
  label: "",
  placeholder: "дд.мм.гггг",
});
const emit = defineEmits<{ "update:modelValue": [value: string] }>();

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

const pad = (n: number): string => String(n).padStart(2, "0");

const parse = (value: string): Date | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
};

const shown = computed(() => {
  const date = parse(props.modelValue);
  return date ? `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}` : "";
});

const root = ref<HTMLElement | null>(null);
const anchor = ref<HTMLElement | null>(null);
/**
 * Позиция поповера — fixed от rect якоря: внутри скроллящегося сайдбара конструктора
 * absolute-панель резалась краями контейнера. Пересчитываем при скролле/ресайзе,
 * у нижнего края экрана переворачиваем вверх, у правого — сдвигаем влево.
 */
const POP_W = 288;
const POP_H = 352;
const popStyle = ref<Record<string, string>>({});
const place = (): void => {
  const el = anchor.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  let top = rect.bottom + 8;
  let left = rect.left;
  if (top + POP_H > window.innerHeight - 8) top = Math.max(8, rect.top - POP_H - 8);
  if (left + POP_W > window.innerWidth - 8) left = window.innerWidth - POP_W - 8;
  if (left < 8) left = 8;
  popStyle.value = { top: `${top}px`, left: `${left}px`, width: `${POP_W}px` };
};
const openState = ref(false);
const onViewport = (): void => {
  if (openState.value) place();
};
watch(openState, (next) => {
  if (next) {
    void nextTick(place);
    window.addEventListener("scroll", onViewport, true);
    window.addEventListener("resize", onViewport);
  } else {
    window.removeEventListener("scroll", onViewport, true);
    window.removeEventListener("resize", onViewport);
  }
});
const today = new Date();
/** открытая страница календаря: месяц, на который указывает значение, иначе — сегодня */
const view = ref({ year: today.getFullYear(), month: today.getMonth() });

const open = computed({
  get: () => openState.value,
  set: (next: boolean) => {
    openState.value = next;
    if (next) {
      const date = parse(props.modelValue) ?? new Date();
      view.value = { year: date.getFullYear(), month: date.getMonth() };
    }
  },
});

const MONTHS = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
];
const title = computed(() => `${MONTHS[view.value.month]} ${view.value.year}`);

const shift = (delta: number): void => {
  const date = new Date(view.value.year, view.value.month + delta, 1);
  view.value = { year: date.getFullYear(), month: date.getMonth() };
};

/** сетка 6×7 с хвостами прошлых/будущих месяцев: как в привычном календаре */
const cells = computed(() => {
  const first = new Date(view.value.year, view.value.month, 1);
  const offset = (first.getDay() + 6) % 7;
  const selected = parse(props.modelValue);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(view.value.year, view.value.month, index + 1 - offset);
    return {
      iso: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      day: date.getDate(),
      outside: date.getMonth() !== view.value.month,
      today:
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate(),
      selected: selected !== null && date.getTime() === selected.getTime(),
    };
  });
});

const pick = (iso: string): void => {
  emit("update:modelValue", iso);
  open.value = false;
};

const pop = ref<HTMLElement | null>(null);
const onDocPointer = (event: Event): void => {
  const target = event.target as Node;
  if (!openState.value) return;
  if (root.value?.contains(target) || pop.value?.contains(target)) return;
  open.value = false;
};
const onKeydown = (event: KeyboardEvent): void => {
  if (event.key === "Escape") open.value = false;
};
onMounted(() => {
  document.addEventListener("pointerdown", onDocPointer);
  document.addEventListener("keydown", onKeydown);
});
onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onDocPointer);
  document.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <label ref="root" class="relative block">
    <span v-if="props.label" class="mb-1 block text-xs font-semibold uppercase tracking-[0.08em] text-ink-mute">{{
      props.label
    }}</span>
    <span ref="anchor" class="relative block cursor-pointer" @click="open = true">
      <input
        readonly
        :value="shown || props.placeholder"
        :class="[
          'input h-10 w-full pr-10 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 focus-visible:border-brand',
          shown ? 'text-ink' : 'text-ink-mute',
        ]"
        :aria-label="props.label || 'Дата'"
        tabindex="0"
      />
      <i
        class="fa-regular fa-calendar pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ink/50"
        aria-hidden="true"
      ></i>
    </span>
    <Teleport to="body">
      <div
        v-if="open"
        ref="pop"
        class="fixed z-50 border border-base-300 bg-base-100 p-3 shadow-xl"
        :style="popStyle"
        role="dialog"
        :aria-label="`Календарь, ${title}`"
      >
        <div class="flex items-center justify-between">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square"
            aria-label="Предыдущий месяц"
            @click="shift(-1)"
          >
            <i class="fa-solid fa-chevron-left" aria-hidden="true"></i>
          </button>
          <p class="text-sm font-semibold text-ink">{{ title }}</p>
          <button type="button" class="btn btn-ghost btn-sm btn-square" aria-label="Следующий месяц" @click="shift(1)">
            <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
          </button>
        </div>
        <div class="mt-2 grid grid-cols-7 gap-1 text-center text-xs text-ink-mute">
          <span v-for="wd in WEEKDAYS" :key="wd">{{ wd }}</span>
        </div>
        <div class="mt-1 grid grid-cols-7 gap-1">
          <button
            v-for="cell in cells"
            :key="cell.iso"
            type="button"
            class="btn btn-ghost btn-sm h-8 w-8 p-0 text-sm font-normal"
            :class="
              cell.selected
                ? 'bg-brand text-white hover:bg-brand-dark'
                : cell.today
                  ? 'border border-ink/40'
                  : cell.outside
                    ? 'text-ink/35'
                    : 'text-ink'
            "
            @click="pick(cell.iso)"
          >
            {{ cell.day }}
          </button>
        </div>
      </div>
    </Teleport>
  </label>
</template>
