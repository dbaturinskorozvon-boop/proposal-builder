import { onMounted, ref } from "vue";
import { decodeCatalog, getCatalogDoc, saveCatalog, type CatalogContent } from "../api/services/catalogdoc";
import { notify } from "../ui";

/**
 * Общий состояние справочника для четырёх разделов-каталогов: документ, sha текущей версии
 * и сохранение целиком. sha уходит на сервер как защита от перезаписи чужой правки; при 409
 * список перечитывается, чтобы правка не потерялась молча.
 */
export function useCatalog(message: string) {
  const content = ref<CatalogContent | null>(null);
  const sha = ref("");
  const loading = ref(true);
  const error = ref("");
  const saving = ref(false);

  const load = async (): Promise<void> => {
    loading.value = true;
    error.value = "";
    try {
      const doc = await getCatalogDoc();
      sha.value = doc.sha;
      content.value = decodeCatalog(doc);
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : "Не удалось загрузить справочник";
    } finally {
      loading.value = false;
    }
  };

  const save = async (): Promise<boolean> => {
    if (!content.value) return false;
    saving.value = true;
    try {
      const result = await saveCatalog(JSON.stringify(content.value), sha.value, message);
      sha.value = result.sha;
      notify("Справочник сохранён", true);
      return true;
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : "Не удалось сохранить справочник";
      notify(text, false);
      if (/верси|sha|обнов/i.test(text)) await load();
      return false;
    } finally {
      saving.value = false;
    }
  };

  onMounted(load);

  return { content, sha, loading, error, saving, load, save };
}
