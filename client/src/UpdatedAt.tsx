import styles from './UpdatedAt.module.css';

const format = new Intl.DateTimeFormat('ru', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function UpdatedAt() {
  const time = import.meta.env.VITE_BUILD_TIME;
  return (
    <p className={styles.updated}>
      Сайт обновлён:{' '}
      <time dateTime={time}>{format.format(new Date(time))}</time>
    </p>
  );
}
