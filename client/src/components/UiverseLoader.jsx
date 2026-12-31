import styles from './UiverseLoader.module.css';

const boxClasses = ['box0', 'box1', 'box2', 'box3', 'box4', 'box5', 'box6', 'box7'];
const taskoraLetters = 'Taskora'.split('');

// From Uiverse.io by Admin12121 - https://uiverse.io/Admin12121/black-sheep-17
// MIT License, Copyright (c) Admin12121 (Admin12121)
export function StartupLoader() {
  return (
    <div className={styles.startupLoader} role="status" aria-label="Loading Taskora">
      <div className={styles.loader}>
        {boxClasses.map((boxClass) => (
          <div className={`${styles.box} ${styles[boxClass]}`} key={boxClass}>
            <div />
          </div>
        ))}
        <div className={styles.ground}>
          <div />
        </div>
      </div>
      <div className={styles.name}>
        {taskoraLetters.map((letter, index) => (
          <span style={{ '--i': index }} key={`${letter}-${index}`}>{letter}</span>
        ))}
      </div>
      <div className={styles.tagline}>Plan smarter. Work better. Achieve more.</div>
    </div>
  );
}
