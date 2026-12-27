import { CopyButton } from '../CopyButton.tsx';
import { useParty } from '../party/party-context.ts';
import styles from '../SidePanel.module.css';

export function AgentPanel() {
  const { partyId } = useParty();
  const address = `${location.origin}/api/parties/${partyId}/mcp`;
  const command = `claude mcp add --transport http dnd ${address}`;

  return (
    <>
      <section>
        <h3>Подключить ИИ-агента</h3>
        <p>
          Агент может рисовать карты по описанию, создавать противников и вести
          бой. Его изменения сразу видны всем в партии.
        </p>
        <p className={styles.hint}>
          Адрес даёт полный доступ к партии, как и ссылка на неё.
        </p>
      </section>
      <section>
        <h3>Claude Code</h3>
        <p>Выполните команду в терминале и начните новую сессию.</p>
        <CopyButton text={command} label="Скопировать команду" />
      </section>
      <section>
        <h3>Другие программы</h3>
        <p>
          Добавьте MCP-сервер с этим адресом. Тип подключения — HTTP, вход не
          нужен.
        </p>
        <CopyButton text={address} label="Скопировать адрес" />
      </section>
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
