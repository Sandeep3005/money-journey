import jsPDF from 'jspdf';

export interface ReportComponent {
  instrument_name: string;
  instrument_type: string;
  current_amount: number;
  instrument_id: string | null;
  start_date: string | null;
  maturity_date: string | null;
  nominee_applicable: 0 | 1;
  nominee_status: 'done' | 'not_done' | 'not_applicable';
  nominee_name: string | null;
  nominee_relationship: string | null;
  contributor_name: string;
}

export interface ReportJourney {
  id: number;
  name: string;
  journey_type: 'long' | 'short';
  target_amount: number;
  target_date: string | null;
  current_total: number;
  components: ReportComponent[];
}

function formatINR(value: number): string {
  return '₹' + value.toLocaleString('en-IN');
}

export function generateReport(journeys: ReportJourney[], userName: string): void {
  const doc = new jsPDF();
  const margin = 14;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  let y = 20;

  const checkPage = () => {
    if (y > pageH - 20) {
      doc.addPage();
      y = 20;
    }
  };

  const line = (text: string, x: number, size: number, bold = false) => {
    checkPage();
    doc.setFontSize(size);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(text, x, y);
    y += size * 0.45 + 2;
  };

  const gap = (px = 4) => { y += px; };

  const divider = () => {
    checkPage();
    doc.setDrawColor(200);
    doc.line(margin, y, pageW - margin, y);
    gap(6);
  };

  // ── Header ──────────────────────────────────────────────────────────────────
  line('MONEY JOURNEY — Portfolio Report', margin, 16, true);
  const date = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  line(`Generated: ${date}   |   User: ${userName}`, margin, 9);
  gap(6);
  divider();

  // ── Summary ─────────────────────────────────────────────────────────────────
  const totalInvested = journeys.reduce((s, j) => s + j.current_total, 0);
  const totalComponents = journeys.reduce((s, j) => s + j.components.length, 0);
  const totalFlags = journeys.reduce(
    (s, j) => s + j.components.filter(c => c.nominee_applicable === 1 && c.nominee_status === 'not_done').length,
    0
  );

  line('SUMMARY', margin, 11, true);
  gap(2);
  line(`Total Invested: ${formatINR(totalInvested)}`, margin + 4, 10);
  line(`Journeys: ${journeys.length}   |   Components: ${totalComponents}   |   Nominee Flags: ${totalFlags}`, margin + 4, 10);
  gap(6);
  divider();

  // ── Journeys ────────────────────────────────────────────────────────────────
  journeys.forEach((journey, idx) => {
    const pct = journey.target_amount > 0
      ? ((journey.current_total / journey.target_amount) * 100).toFixed(1)
      : '0.0';

    line(
      `${idx + 1}. ${journey.name.toUpperCase()}  (${journey.journey_type === 'long' ? 'Long-term' : 'Short-term'})`,
      margin, 12, true
    );
    gap(2);
    line(`Target: ${formatINR(journey.target_amount)}   |   Progress: ${formatINR(journey.current_total)} (${pct}%)`, margin + 4, 10);
    if (journey.target_date) line(`Target Date: ${journey.target_date}`, margin + 4, 10);
    gap(4);

    if (journey.components.length === 0) {
      line('No components added yet.', margin + 6, 9);
    } else {
      journey.components.forEach(comp => {
        line(`• ${comp.instrument_name}  [${comp.instrument_type}]`, margin + 4, 10, true);
        gap(1);
        line(`Owner: ${comp.contributor_name}`, margin + 10, 9);
        line(`Current Amount: ${formatINR(comp.current_amount)}`, margin + 10, 9);
        if (comp.instrument_id)  line(`Account / Policy ID: ${comp.instrument_id}`, margin + 10, 9);
        if (comp.start_date)     line(`Start Date: ${comp.start_date}`, margin + 10, 9);
        if (comp.maturity_date)  line(`Maturity Date: ${comp.maturity_date}`, margin + 10, 9);

        if (comp.nominee_applicable === 1) {
          if (comp.nominee_name)         line(`Nominee: ${comp.nominee_name}`, margin + 10, 9);
          if (comp.nominee_relationship) line(`Nominee Relationship: ${comp.nominee_relationship}`, margin + 10, 9);
          const statusLabel = comp.nominee_status === 'done' ? 'Done' : 'MISSING ⚠';
          line(`Nominee Status: ${statusLabel}`, margin + 10, 9);
        }
        gap(4);
      });
    }

    divider();
  });

  doc.save('money-journey-report.pdf');
}
