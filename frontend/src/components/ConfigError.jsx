/** Board 38's config error, shown instead of the app when the build lacks its Supabase settings (R13). */
export default function ConfigError({ missing }) {
  return (
    <main
      role="alert"
      style={{
        maxWidth: '41rem',
        margin: '4rem auto',
        padding: 'var(--pks-space-7)',
        border: '1px solid var(--pks-status-danger)',
        borderRadius: 'var(--pks-radius-xl)',
        background: 'var(--pks-surface-card)',
        color: 'var(--pks-text-primary)',
        fontFamily: 'var(--pks-font-sans)',
      }}
    >
      <h1 style={{ margin: '0 0 var(--pks-space-4)', fontSize: 'var(--pks-text-size-heading)' }}>PKS couldn&apos;t start</h1>
      <p style={{ margin: 0, color: 'var(--pks-text-secondary)' }}>
        The app is missing its server settings. If you run PKS yourself, set{' '}
        {missing.map((name, i) => (
          <span key={name}>{i > 0 && ' and '}<code>{name}</code></span>
        ))}
        , then rebuild.
      </p>
    </main>
  );
}
