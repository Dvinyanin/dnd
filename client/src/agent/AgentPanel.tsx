import { useState } from 'react';
import { getErrorText, request } from '../api.ts';
import { CopyButton } from '../CopyButton.tsx';
import { useParty } from '../party/party-context.ts';
import styles from '../SidePanel.module.css';

export function AgentPanel() {
  const { partyId } = useParty();
  const [key, setKey] = useState<string | null>(null);
  const [failedStatus, setFailedStatus] = useState<number | null>(null);
  const path = `/api/parties/${partyId}`;
  const address = `${location.origin}${path}/mcp`;
  const header = `Authorization: Bearer ${key}`;
  const command = `claude mcp add --transport http dnd ${address} --header "${header}"`;

  const createKey = async () => {
    const result = await request<{ key: string }>('POST', `${path}/agent-key`);
    setFailedStatus(result.ok ? null : result.status);
    if (result.ok) setKey(result.data.key);
  };

  return (
    <>
      <section>
        <h3>Подключить ИИ-агента</h3>
        <p>
          Агент может рисовать карты по описанию, создавать противников и вести
          бой. Его изменения сразу видны всем, кому открыт лист.
        </p>
        <button onClick={createKey}>
          {key ? 'Создать другой ключ' : 'Создать ключ'}
        </button>
        {failedStatus !== null && (
          <p role="alert">{getErrorText(failedStatus)}</p>
        )}
        <p className={styles.hint}>
          Ключ даёт права мастера в этой партии, не показывайте его никому. Он
          виден один раз, а новый ключ отключает прежний.
        </p>
      </section>
      {key && (
        <>
          <section>
            <h3>Claude Code</h3>
            <p>Выполните команду в терминале и начните новую сессию.</p>
            <CopyButton text={command} label="Скопировать команду" />
          </section>
          <section>
            <h3>Другие программы</h3>
            <p>
              Добавьте MCP-сервер с этим адресом и заголовком. Тип подключения —
              HTTP.
            </p>
            <CopyButton text={address} label="Скопировать адрес" />
            <CopyButton text={header} label="Скопировать заголовок" />
          </section>
        </>
      )}
      <section>
        <h3>Что можно попросить</h3>
        <p>
          «Нарисуй подвал таверны: погреб 30 на 20 футов, коридор и потайная
          комната за ним».
        </p>
        <p>«Поставь в погреб четырёх гоблинов и начни бой с героями».</p>
      </section>
    </>
  );
}
