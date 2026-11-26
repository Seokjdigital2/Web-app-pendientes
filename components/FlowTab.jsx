'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Controls, Handle, Position, MarkerType } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { allClients, colorOf, tasksOf, U, DAY, monthRange, peopleOf, SKEY, allCategoryOptions } from '@/lib/gantt';
import AddTaskModal from './AddTaskModal';

const COL_WIDTH = 230;
const ROW_HEIGHT = 112;

function shiftMonthAnchor(anchorISO, delta) {
  const [y, m] = anchorISO.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-01';
}

function monthLabel(anchorISO) {
  const [y, m] = anchorISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function wouldCreateCycle(sourceId, targetId, list) {
  let cur = list.find((t) => t.id === sourceId);
  const seen = new Set();
  while (cur && cur.dependsOn) {
    if (cur.dependsOn === targetId) return true;
    if (seen.has(cur.dependsOn)) break;
    seen.add(cur.dependsOn);
    cur = list.find((t) => t.id === cur.dependsOn);
  }
  return false;
}

function TaskNode({ data }) {
  const { task, respLabel, blockedOn } = data;
  return (
    <div className={`flow-node st-${SKEY[task.status] || 'p'}${blockedOn ? ' flow-node-blocked' : ''}`}>
      <Handle type="target" position={Position.Left} />
      <div className="flow-node-title">{task.activity || '(sin nombre)'}</div>
      <div className="flow-node-meta">
        <span>{respLabel || '— sin asignar —'}</span>
        <span className="flow-node-status">{task.status || 'Pendiente'}</span>
      </div>
      <div className="flow-node-dates">
        {task.start}{task.end && task.end !== task.start ? ` → ${task.end}` : ''}
        {task.freq ? ` · ↻ ${task.freq}` : ''}
      </div>
      {blockedOn && <div className="flow-node-blocked-chip">⛔ depende de &quot;{blockedOn}&quot;</div>}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const nodeTypes = { task: TaskNode };

function FlowCanvas({ items, clients, tasks, onCreateTask, onUpdateTask, onFocusClient }) {
  const CL = useMemo(() => allClients(clients, items), [clients, items]);
  const [clientId, setClientId] = useState('');
  const [monthAnchor, setMonthAnchor] = useState(() => {
    const d = new Date();
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-01';
  });
  const [people, setPeople] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [pendingSource, setPendingSource] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    if (!clientId && CL.length) setClientId(CL[0].id);
  }, [CL, clientId]);

  useEffect(() => {
    fetch('/api/people').then((r) => r.json()).then((d) => setPeople(d.people || [])).catch(() => {});
  }, []);

  function toast(msg) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  }

  async function createPerson(label) {
    const res = await fetch('/api/people', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label }) });
    const data = await res.json();
    if (data.person) {
      setPeople((prev) => (prev.some((p) => p.id === data.person.id) ? prev : [...prev, data.person]));
      return data.person;
    }
    return null;
  }

  const client = CL.find((c) => c.id === clientId);

  const { start: monthStart, end: monthEnd } = monthRange(monthAnchor);
  const winStart = U(monthStart);
  const windowDays = Math.round((U(monthEnd) - winStart) / DAY) + 1;

  const clientRealTasks = useMemo(
    () => (client ? tasksOf(client.id, clients, items, tasks, winStart, windowDays).filter((t) => !t.panel) : []),
    [client, clients, items, tasks, winStart, windowDays]
  );

  const inMonth = useMemo(
    () => clientRealTasks.filter((t) => {
      if (!t.start) return false;
      const end = t.end || t.start;
      return t.start <= monthEnd && end >= monthStart;
    }),
    [clientRealTasks, monthStart, monthEnd]
  );

  const unscheduled = useMemo(() => clientRealTasks.filter((t) => !t.start), [clientRealTasks]);

  function respLabelOf(t) {
    if (Array.isArray(t.assigneeIds) && t.assigneeIds.length) {
      return t.assigneeIds.map((id) => people.find((p) => p.id === id)?.label || id).join(', ');
    }
    return peopleOf(t.resp).map((p) => p.label).join(', ');
  }

  const { nodes, edges } = useMemo(() => {
    const sorted = [...inMonth].sort((a, b) => a.start.localeCompare(b.start) || (a.end || '').localeCompare(b.end || ''));
    const colOf = {};
    [...new Set(sorted.map((t) => t.start))].sort().forEach((d, i) => { colOf[d] = i; });
    const rowCount = {};
    const idsShown = new Set(sorted.map((t) => t.id));

    const nds = sorted.map((t) => {
      const col = colOf[t.start] ?? 0;
      const row = rowCount[col] ?? 0;
      rowCount[col] = row + 1;
      const dep = t.dependsOn ? clientRealTasks.find((x) => x.id === t.dependsOn) : null;
      const blockedOn = dep && dep.status !== 'Hecho' ? dep.activity : null;
      return {
        id: t.id,
        type: 'task',
        position: { x: col * COL_WIDTH, y: row * ROW_HEIGHT },
        draggable: false,
        data: { task: t, respLabel: respLabelOf(t), blockedOn },
      };
    });

    const eds = [];
    sorted.forEach((t) => {
      if (t.dependsOn && idsShown.has(t.dependsOn)) {
        const dep = clientRealTasks.find((x) => x.id === t.dependsOn);
        eds.push({
          id: `${t.dependsOn}->${t.id}`,
          source: t.dependsOn,
          target: t.id,
          animated: !dep || dep.status !== 'Hecho',
          markerEnd: { type: MarkerType.ArrowClosed },
          style: { stroke: dep && dep.status === 'Hecho' ? '#1FA97F' : '#425274', strokeWidth: 2 },
        });
      }
    });
    return { nodes: nds, edges: eds };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inMonth, clientRealTasks, people]);

  const onConnect = useCallback((connection) => {
    const { source, target } = connection;
    if (!source || !target || source === target) return;
    if (wouldCreateCycle(source, target, clientRealTasks)) {
      toast('Esa conexión crearía un ciclo (una depende de la otra y viceversa).');
      return;
    }
    onUpdateTask(target, { dependsOn: source }).catch((e) => toast(e.message || 'No se pudo enlazar'));
  }, [clientRealTasks, onUpdateTask]);

  const onConnectEnd = useCallback((event, connectionState) => {
    if (connectionState?.isValid) return;
    const fromId = connectionState?.fromNode?.id;
    if (!fromId) return;
    setPendingSource(fromId);
    setAddOpen(true);
  }, []);

  const onEdgesDelete = useCallback((toDelete) => {
    toDelete.forEach((e) => {
      onUpdateTask(e.target, { dependsOn: '' }).catch(() => {});
    });
  }, [onUpdateTask]);

  async function handleCreateFromCanvas(form) {
    const assigneePeople = peopleOf(form.resp || '');
    for (const p of assigneePeople) {
      if (!people.some((pp) => pp.id === p.k)) await createPerson(p.label);
    }
    try {
      await onCreateTask({
        client: client.id,
        activity: form.activity,
        category: form.category,
        projectType: form.projectType,
        priority: form.priority,
        freq: form.freq,
        objectiveParticular: form.objectiveParticular,
        metric: form.metric,
        reviewDate: form.reviewDate,
        dependsOn: form.dependsOn,
        hours: form.hours,
        resp: form.resp,
        assigneeIds: assigneePeople.map((p) => p.k),
        status: form.status,
        start: form.start,
        end: form.end,
        deliverable: form.deliverable,
        note: form.note,
        dateKind: 'agreed',
      });
      toast('Pendiente agregado al flujo');
    } catch (e) {
      toast(e.message || 'No se pudo agregar el pendiente');
    }
  }

  const categoryOptions = useMemo(() => allCategoryOptions(), []);

  if (!CL.length) {
    return <div className="empty"><b>Todavía no hay clientes</b>Agrega uno desde el Gantt primero.</div>;
  }

  return (
    <div id="gx">
      <div className="section-head">
        <div>
          <h2>Flujo de {client?.name || '…'}</h2>
          <p>Arrastra del borde derecho de un pendiente a otro para enlazarlos (&quot;depende de&quot;); suelta en un espacio vacío para crear uno nuevo ya enlazado.</p>
        </div>
        <button className="primary" onClick={() => { setPendingSource(null); setAddOpen(true); }}>+ Agregar pendiente</button>
      </div>

      <div className="gx-tabs">
        {CL.map((c) => (
          <button key={c.id} className="gx-tab" aria-current={clientId === c.id ? 'page' : undefined} onClick={() => setClientId(c.id)}>
            <span className="dot" style={{ background: colorOf(c) }}></span>{c.name}
          </button>
        ))}
      </div>

      <div className="controls" style={{ margin: '10px 0' }}>
        <div className="chips" style={{ alignItems: 'center' }}>
          <button className="btn" onClick={() => setMonthAnchor((a) => shiftMonthAnchor(a, -1))}>← mes anterior</button>
          <span className="mono" style={{ textTransform: 'capitalize', fontSize: 12.5 }}>{monthLabel(monthAnchor)}</span>
          <button className="btn" onClick={() => setMonthAnchor((a) => shiftMonthAnchor(a, 1))}>mes siguiente →</button>
        </div>
      </div>

      <div className="flow-wrap">
        {nodes.length ? (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onConnect={onConnect}
            onConnectEnd={onConnectEnd}
            onEdgesDelete={onEdgesDelete}
            onNodeClick={(e, node) => onFocusClient(client.id)}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background gap={24} />
            <Controls showInteractive={false} />
          </ReactFlow>
        ) : (
          <div className="empty"><b>Sin pendientes este mes</b>Cambia de mes o agrega uno nuevo para {client?.name}.</div>
        )}
      </div>

      {unscheduled.length > 0 && (
        <section className="undated" style={{ marginTop: 14 }}>
          <h3>Sin programar</h3>
          <p className="sub">No tienen fecha de inicio, así que no aparecen en el lienzo. Agrégales fecha desde el Gantt.</p>
          <div className="u-list">
            {unscheduled.map((t) => (
              <div className="u-item" key={t.id}>
                <div className="t-name" style={{ border: 'none' }}>{t.activity}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <AddTaskModal
        open={addOpen}
        clients={client ? [client] : []}
        categories={categoryOptions}
        getTasksForClient={() => clientRealTasks}
        initialValues={{ clientName: client?.name || '', dependsOn: pendingSource || '' }}
        onClose={() => setAddOpen(false)}
        onCreate={async (form) => { await handleCreateFromCanvas(form); setAddOpen(false); }}
      />
      <div className={`toast${toastMsg ? ' show' : ''}`}>{toastMsg}</div>
    </div>
  );
}

export default function FlowTab(props) {
  return (
    <section className="panel active">
      <ReactFlowProvider>
        <FlowCanvas {...props} />
      </ReactFlowProvider>
    </section>
  );
}
