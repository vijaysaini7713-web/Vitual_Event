import { Download } from 'lucide-react';
import { useState } from 'react';
import { useApp, useCollection } from '../../lib/hooks';
import { downloadCsv, fmtTime } from '../../lib/util';
import { Button, Empty, inputCls } from '../../components/ui';
import { PageHeader } from './AdminApp';

export default function LeadsPage() {
  const { me } = useApp();
  const [leads] = useCollection('leads');
  const [booths] = useCollection('booths');
  const [booth, setBooth] = useState(me?.role === 'exhibitor' ? me.boothId ?? '' : '');
  const name = (id: string) => booths.find((b) => b.id === id)?.name ?? id;
  const list = leads.filter((l) => !booth || l.boothId === booth).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div>
      <PageHeader title="Leads" sub="Enquiries submitted from booth lead forms.">
        {me?.role !== 'exhibitor' && (
          <select className={inputCls + ' w-56'} value={booth} onChange={(e) => setBooth(e.target.value)}>
            <option value="">All booths</option>
            {booths.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <Button variant="outline" onClick={() => downloadCsv('leads.csv', list.map(({ id, userId, boothId, ...l }) => ({ booth: name(boothId), ...l })))}>
          <Download size={15} /> Export CSV
        </Button>
      </PageHeader>
      <div className="p-6">
        <div className="overflow-x-auto rounded-2xl border bg-white">
          <table className="w-full text-sm">
            <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
              <tr>{['When', 'Booth', 'Name', 'Contact', 'Company', 'Product', 'Qty / Budget', 'Message'].map((h) => <th key={h} className="px-3 py-2">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y">
              {list.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-neutral-500">{fmtTime(l.createdAt)}</td>
                  <td className="px-3 py-2">{name(l.boothId)}</td>
                  <td className="px-3 py-2 font-medium">{l.name}</td>
                  <td className="px-3 py-2 text-xs">{l.email}<br />{l.phone}</td>
                  <td className="px-3 py-2">{l.company}</td>
                  <td className="px-3 py-2">{l.product}</td>
                  <td className="px-3 py-2 text-xs">{l.quantity} {l.budget && `/ ${l.budget}`}</td>
                  <td className="max-w-xs px-3 py-2 text-xs text-neutral-600">{l.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!list.length && <Empty>No leads yet.</Empty>}
        </div>
      </div>
    </div>
  );
}
