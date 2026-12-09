/**
 * Эмодзи из справочников бонусов заменяем глифом FontAwesome: в интерфейсе бренда
 * эмодзи не живут (разные ОС рисуют их по-своему), а глиф один и тот же везде.
 * Один дом у соответствия — и конструктор, и админка показывают одну и ту же иконку.
 */
const BONUS_GLYPHS: { match: string; icon: string }[] = [
  { match: "🎁", icon: "fa-gift" },
  { match: "📞", icon: "fa-phone" },
  { match: "🤝", icon: "fa-handshake" },
  { match: "🎯", icon: "fa-bullseye" },
  { match: "💡", icon: "fa-lightbulb" },
  { match: "🛡", icon: "fa-shield-halved" },
  { match: "🚀", icon: "fa-rocket" },
  { match: "⚡", icon: "fa-bolt" },
  { match: "📈", icon: "fa-chart-line" },
  { match: "💎", icon: "fa-gem" },
  { match: "🧩", icon: "fa-puzzle-piece" },
  { match: "⚙", icon: "fa-gear" },
  { match: "✅", icon: "fa-circle-check" },
  { match: "🔥", icon: "fa-fire" },
  { match: "🤖", icon: "fa-robot" },
  { match: "💰", icon: "fa-coins" },
];

/** Каталог глифов для выбора в админке: редактор бонуса ставит иконку отсюда. */
export const BONUS_ICON_CHOICES = [
  "fa-gift",
  "fa-phone",
  "fa-handshake",
  "fa-bullseye",
  "fa-lightbulb",
  "fa-shield-halved",
  "fa-rocket",
  "fa-bolt",
  "fa-chart-line",
  "fa-gem",
  "fa-puzzle-piece",
  "fa-gear",
  "fa-circle-check",
  "fa-fire",
  "fa-robot",
  "fa-coins",
  "fa-star",
];

export const bonusGlyph = (icon: string | null): string => {
  const value = (icon ?? "").trim();
  if (value.startsWith("fa-")) return value;
  return BONUS_GLYPHS.find((row) => row.match && Boolean(icon) && (icon ?? "").includes(row.match))?.icon ?? "fa-star";
};
