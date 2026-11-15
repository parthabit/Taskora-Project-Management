export default function LivePill({ status }) {
  const text = status === 'live' ? 'Live' : status === 'polling' ? 'Refreshing every 15s' : 'Connecting…';
  return (
    <span className={`live-pill ${status}`} role="status" title={status === 'live' ? 'Changes from your team appear instantly' : 'Real-time connection unavailable; checking for changes periodically'}>
      <i />{text}
    </span>
  );
}
