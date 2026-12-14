import type { EvaFlowCell, EvaFlowGraph } from '@/components/evangelion/flow'

const column = (prefix: string, labels: string[]): EvaFlowCell[] =>
  labels.map((label, i) => ({ id: `${prefix}${i}`, label: label || undefined }))

/**
 * ICB-01's onboard systems as a logic-flow graph. The intrusion enters at the
 * network stack and spreads toward weapons and the lance link; the core holds.
 */
export const ICB_FLOW: EvaFlowGraph = {
  nodes: [
    {
      id: 'core',
      type: 'stack',
      size: 'lg',
      position: { x: 0, y: 0 },
      tags: [
        { at: 0, label: 'A-1' },
        { at: 7, label: 'B-1' },
        { at: 14, label: 'C-1' },
      ],
      cells: column('c', [
        'boot', 'rdsync', 'ldmap', '', 'hudinit', 'navinit', '', 'heatchk', 'sinkcyc', '',
        'tgtlock', 'tgtpass', '', 'gyro', 'stabl', '', 'ejectarm', 'pilotio',
      ]),
      banner: { text: 'CORE', sub: ['icb-01', 'rev 4.2', 'pilot io', 'sys main'] },
    },
    {
      id: 'net',
      type: 'stack',
      position: { x: 330, y: 10 },
      name: 'NETsys',
      namePosition: 'top',
      tags: [
        { at: 0, label: 'A-2' },
        { at: 6, label: 'B-2' },
      ],
      cells: column('n', [
        'handshk', 'pktack', '', 'relay na', 'relay eu', 'relay ap', 'relay oc', 'relay sa', 'relay af',
        '', 'crcchk', 'resend', 'keyx',
      ]),
    },
    {
      id: 'lance',
      type: 'stack',
      position: { x: 640, y: 150 },
      name: 'LANCEsys',
      gutterWidth: 40,
      cellWidth: 60,
      tags: [
        { at: 0, label: 'A-3' },
        { at: 5, label: 'B-3' },
      ],
      cells: column('l', ['fmtn', 'waypt', 'tgtshare', '', 'c3 sync', 'c3 slave', 'ecm', '', 'bapscan', 'iff', 'iffack']),
    },
    {
      id: 'wpn',
      type: 'stack',
      position: { x: 900, y: 0 },
      name: 'WPNsys',
      tags: [
        { at: 0, label: 'A-4' },
        { at: 5, label: 'B-4' },
        { at: 10, label: 'C-4' },
      ],
      cells: column('w', [
        'grp 1', 'mlas l', 'mlas r', '', 'grp 2', 'lrm 20', 'lrm feed', '', 'grp 3', 'ac 20', 'ac feed',
        '', 'ams', 'jj arm', 'heatcut',
      ]),
    },
    {
      id: 'trace',
      type: 'listing',
      position: { x: 1180, y: 10 },
      title: 'TRACE',
      lines: 60,
      seed: 26,
      width: 210,
      sideWidth: 110,
      sections: [
        { at: 0, label: 'net_in', rows: ['pktack', 'crcchk', 'resend', '', 'keyx 0x1f'] },
        { at: 12, label: 'c3_link', rows: ['c3 sync', 'c3 slave', 'tgtshare'] },
        { at: 26, label: 'wpn_bus', rows: ['grp 3', 'ac feed', 'heatcut', 'jj arm'] },
      ],
      ports: [
        { id: 't0', at: 2 },
        { id: 't1', at: 14 },
        { id: 't2', at: 28 },
      ],
    },
  ],
  links: [
    { id: 'core-net', from: 'core.c1', to: 'net.n0', weight: 2 },
    { id: 'core-lance', from: 'core.c11', to: 'lance.l0', weight: 1 },
    { id: 'net-lance', from: 'net.n10', to: 'lance.l4', weight: 1 },
    { id: 'net-wpn', from: 'net.n12', to: 'wpn.w0', weight: 1 },
    { id: 'lance-wpn', from: 'lance.l2', to: 'wpn.w8', weight: 2 },
    { id: 'net-trace', from: 'net.n1', to: 'trace.t0', double: true, weight: 2 },
    { id: 'lance-trace', from: 'lance.l5', to: 'trace.t1', weight: 1 },
    { id: 'wpn-trace', from: 'wpn.w10', to: 'trace.t2', weight: 3 },
  ],
}
