import { useState } from 'react';
import type { Member } from '@dnd/shared';
import { LinkButton } from '../account/LinkButton.tsx';
import { getErrorText, request, type ApiResult } from '../api.ts';
import styles from './MembersPanel.module.css';
import { useParty } from './party-context.ts';

function getRoleText({ isOwner, isMaster }: Member) {
  if (isOwner) return isMaster ? 'владелец, мастер' : 'владелец, игрок';
  return isMaster ? 'мастер' : 'игрок';
}

export function MembersPanel() {
  const { partyId, members, userId } = useParty();
  const [failedStatus, setFailedStatus] = useState<number | null>(null);
  const isOwner = members.some(
    (member) => member.isOwner && member.id === userId,
  );

  const finish = (result: ApiResult<unknown>) =>
    setFailedStatus(result.ok ? null : result.status);

  const getPath = ({ id }: Member) => `/api/parties/${partyId}/members/${id}`;

  const toggleMaster = async (member: Member) => {
    const body = { isMaster: !member.isMaster };
    finish(await request('PUT', getPath(member), body));
  };

  const handleRemove = async (member: Member) => {
    const isSelf = member.id === userId;
    const question = isSelf
      ? 'Выйти из партии? Вернуться можно будет только по новому приглашению.'
      : `Убрать «${member.name}» из партии?`;
    if (!confirm(question)) return;
    const result = await request('DELETE', getPath(member));
    finish(result);
    if (result.ok && isSelf) location.assign('/');
  };

  return (
    <>
      <section>
        <h3>Участники</h3>
        <ul className={styles.members} aria-label="Участники">
          {members.map((member) => (
            <li key={member.id}>
              <span>
                {member.name}
                {member.id === userId && ' (вы)'}
                <small>{getRoleText(member)}</small>
              </span>
              <span className={styles.tools}>
                {isOwner && (
                  <button onClick={() => toggleMaster(member)}>
                    {member.isMaster ? 'Снять мастера' : 'Сделать мастером'}
                  </button>
                )}
                {!member.isOwner && (isOwner || member.id === userId) && (
                  <button onClick={() => handleRemove(member)}>
                    {member.id === userId ? 'Выйти из партии' : 'Убрать'}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {failedStatus !== null && (
          <p className={styles.error} role="alert">
            {getErrorText(failedStatus)}
          </p>
        )}
        <p>
          Мастера видят и меняют всё. Игроки видят только открытые листы и
          управляют своими персонажами.
        </p>
      </section>
      {isOwner && (
        <section>
          <h3>Пригласить игрока</h3>
          <p>
            Ссылка для одного человека, действует 7 дней. Если у него ещё нет
            аккаунта, он зарегистрируется по ней же.
          </p>
          <LinkButton
            page="invite"
            label="Ссылка-приглашение"
            path={`/api/parties/${partyId}/invites`}
            text="Создать приглашение"
          />
        </section>
      )}
    </>
  );
}
