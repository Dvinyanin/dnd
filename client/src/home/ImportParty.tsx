import { useRef, useState, type ChangeEvent } from 'react';
import styles from './HomePage.module.css';

const errorsByStatus: Partial<Record<number, string>> = {
  400: 'Это не файл партии, или он повреждён.',
  413: 'Файл слишком большой.',
  415: 'В файле есть картинка, которую не получилось открыть.',
  429: 'Слишком много загрузок подряд. Попробуйте позже.',
  503: 'Сервер занят загрузкой другой партии. Попробуйте через минуту.',
  507: 'На сервере закончилось место для картинок.',
};

const failedText =
  'Не удалось загрузить партию. Проверьте связь и попробуйте снова.';

export function ImportParty() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/parties/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/zip' },
        body: file,
      });
      if (response.ok) {
        const { id } = (await response.json()) as { id: string };
        location.assign(`/p/${id}`);
        return;
      }
      setError(errorsByStatus[response.status] ?? failedText);
    } catch {
      setError(failedText);
    }
    setLoading(false);
  };

  return (
    <div className={styles.import}>
      <button disabled={loading} onClick={() => fileInput.current?.click()}>
        {loading ? 'Загрузка партии…' : 'Загрузить из файла'}
      </button>
      <p>Создаст новую партию из скачанного файла.</p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <input
        ref={fileInput}
        type="file"
        hidden
        accept=".zip"
        aria-label="Файл партии"
        onChange={handleFile}
      />
    </div>
  );
}
