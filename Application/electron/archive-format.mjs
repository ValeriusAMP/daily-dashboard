export function archiveFilename(now=new Date()) {
  return `archive-${now.toISOString().replace(/[:.]/g,'-')}.json`;
}

export function archiveDocument(tasks,source,now=new Date()) {
  const ordered=[...tasks].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  return {
    schema_version:1,
    kind:'vc-dashboard-archive',
    exported_at:now.toISOString(),
    source,
    scope:'All archived tasks at export time, including their full Markdown notes.',
    reporting_notes:'Archived does not necessarily mean completed. Due dates are deadlines, not completion dates. Creation/completion/archive timestamps were not tracked for these tasks; no monthly date range is inferred.',
    summary:{
      task_count:ordered.length,
      by_status:Object.fromEntries(['todo','doing','done'].map(status=>[status,ordered.filter(t=>t.status===status).length])),
      by_priority:Object.fromEntries(['high','medium','low'].map(priority=>[priority,ordered.filter(t=>t.priority===priority).length]))
    },
    tasks:ordered
  };
}
