import styles from './PageSkeleton.module.css'

/** Placeholder shown while a lazily loaded page downloads; announces itself to assistive technology. */
export function PageSkeleton({ label }: { label: string }) {
  return (
    <div className={styles.page} role="status" aria-label={label}>
      <i className={styles.eyebrow} /><i className={styles.title} /><i className={styles.line} />
      <div className={styles.cards}><i /><i /><i /><i /></div>
      <i className={styles.panel} />
    </div>
  )
}
