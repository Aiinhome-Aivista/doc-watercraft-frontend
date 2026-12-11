import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import logo from '@/assets/logo.jpeg';

const getLogoImage = (src: string): Promise<HTMLImageElement | null> => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = src;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
  });
};

const fmtAmt = (val: any) =>
  Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const fmtQtyRate = (val: any) =>
  Number(val || 0).toLocaleString('en-IN');

const formatToDDMMYYYY = (dateStr?: string) => {
  if (!dateStr) return '';
  const parts = String(dateStr).split('T')[0].split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
};

export const generateInvoicePdf = async (bill: any) => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Draw Top navy banner (Hex #0D2137 = RGB 13, 33, 55)
  doc.setFillColor(13, 33, 55);
  doc.rect(0, 0, 210, 48, 'F');

  // Draw diagonal accent stripe in navy banner (Hex #0A1B2E = RGB 10, 27, 46)
  doc.setFillColor(10, 27, 46);
  doc.triangle(120, 0, 160, 0, 120, 48, 'F');

  // Try drawing the logo image
  const logoImg = await getLogoImage(logo);
  if (logoImg) {
    doc.addImage(logoImg, 'JPEG', 15, 12, 22, 22);
  }

  // Title & Address details next to logo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Irc Multimodal Haldia Private Limited', 42, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(175, 195, 220);
  doc.text('IRC House, 1 St, 1 Sunyat Sen Street', 42, 19);
  doc.text('Kolkata, Poddar Court', 42, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(200, 149, 42);
  doc.text('GSTIN/UIN: 19AAGCI5670M1ZY', 42, 28);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(175, 195, 220);
  doc.text('PAN/IT No: AAGC15670M  |  State: West Bengal (Code: 19)', 42, 33);

  // INVOICE label (right side)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(139, 174, 212);
  doc.text('TAX INVOICE', 195, 20, { align: 'right' });

  // Gold accent line under banner
  doc.setFillColor(200, 149, 42);
  doc.rect(0, 48, 210, 1.5, 'F');

  // Billing Metadata Section
  const metaY = 58;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(138, 155, 176);
  doc.text('BILL TO:', 15, metaY);
  doc.text('INVOICE DATE:', 120, metaY);
  doc.text('INVOICE NO:', 120, metaY + 6);

  // Party Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(28, 43, 58);
  doc.text(bill.party_name || '', 15, metaY + 6);

  // Invoice Date Value
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(28, 43, 58);
  doc.text(formatToDDMMYYYY(bill.bill_date), 195, metaY, { align: 'right' });

  // Bill Number Value
  doc.text(bill.voucher_number || '', 195, metaY + 6, { align: 'right' });

  // Party Address
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(61, 79, 99);
  doc.text(bill.address || '', 15, metaY + 11);

  // Party GSTIN
  if (bill.gst_number) {
    doc.text(`GSTIN/UIN: ${bill.gst_number}`, 15, metaY + 16);
  }

  // Party PAN & State
  let panStateText = '';
  if (bill.pan_number) panStateText += `PAN/IT No: ${bill.pan_number}`;
  if (bill.state) {
    if (panStateText) panStateText += '  |  ';
    const stateName = bill.state.replace(/\b\w/g, (c: string) => c.toUpperCase());
    panStateText += `State: ${stateName}`;
  }
  if (panStateText) {
    doc.text(panStateText, 15, metaY + 21);
  }

  // Divider line
  doc.setDrawColor(232, 236, 240);
  doc.setLineWidth(0.5);
  doc.line(15, metaY + 25, 195, metaY + 25);

  // Group details collectively by Activity / Particulars (ledger head wise)
  const groupedMap = new Map<string, {
    activity: string;
    qty: number;
    rate: number;
    amount: number;
    gst_rate: number;
    gst_amount: number;
  }>();

  (bill.details || []).forEach((det: any) => {
    const actName = det.activity || det.activity_name || 'Other';
    const qty = Number(det.qty || 0);
    const rate = Number(det.rate || 0);
    const amt = Number(det.amount || 0);
    const gstRate = Number(det.gst_rate || 0);
    const gstAmt = Number(det.gst_amount || 0);

    const existing = groupedMap.get(actName);
    if (existing) {
      existing.qty += qty;
      existing.amount += amt;
      existing.gst_amount += gstAmt;
      if (existing.rate !== rate && existing.qty > 0) {
        existing.rate = existing.amount / existing.qty;
      }
    } else {
      groupedMap.set(actName, {
        activity: actName,
        qty,
        rate,
        amount: amt,
        gst_rate: gstRate,
        gst_amount: gstAmt,
      });
    }
  });

  const groupedRows = Array.from(groupedMap.values());
  const sumBase = groupedRows.reduce((s, r) => s + r.amount, 0);
  const sumGst = groupedRows.reduce((s, r) => s + r.gst_amount, 0);

  // Itemized Table (Ledger Head Wise)
  autoTable(doc, {
    startY: metaY + 29,
    margin: { top: 87, left: 15, right: 15, bottom: 20 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    theme: 'striped',
    head: [[
      'Particulars',
      'Quantity',
      'Rate',
      'Base Amount',
      'GST Rate (%)',
      'GST Amount',
      'Total',
    ]],
    body: [
      ...groupedRows.map((row) => [
        row.activity,
        fmtQtyRate(row.qty),
        fmtAmt(row.rate),
        fmtAmt(row.amount),
        `${row.gst_rate}%`,
        fmtAmt(row.gst_amount),
        fmtAmt(row.amount + row.gst_amount),
      ]),
      [
        { content: 'Total', styles: { fontStyle: 'bold', fillColor: [240, 244, 248] } },
        { content: '', styles: { fillColor: [240, 244, 248] } },
        { content: '', styles: { fillColor: [240, 244, 248] } },
        { content: fmtAmt(sumBase), styles: { fontStyle: 'bold', fillColor: [240, 244, 248] } },
        { content: '', styles: { fillColor: [240, 244, 248] } },
        { content: fmtAmt(sumGst), styles: { fontStyle: 'bold', fillColor: [240, 244, 248] } },
        { content: fmtAmt(sumBase + sumGst), styles: { fontStyle: 'bold', fillColor: [240, 244, 248] } },
      ],
    ],
    headStyles: {
      fillColor: [13, 33, 55],
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left',
      valign: 'middle',
    },
    columnStyles: {
      0: { halign: 'left', cellWidth: 46 },
      1: { halign: 'right', cellWidth: 18 },
      2: { halign: 'right', cellWidth: 20 },
      3: { halign: 'right', cellWidth: 26 },
      4: { halign: 'right', cellWidth: 22 },
      5: { halign: 'right', cellWidth: 22 },
      6: { halign: 'right', cellWidth: 26 },
    },
    styles: {
      fontSize: 8.5,
      cellPadding: { top: 2.8, bottom: 2.8, left: 2, right: 2 },
      font: 'helvetica',
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index >= 1) {
        data.cell.styles.halign = 'right';
      }
    },
  });

  const tableEndY = (doc as any).lastAutoTable.finalY + 8;
  doc.setDrawColor(200, 149, 42);
  doc.setLineWidth(0.5);
  doc.line(15, tableEndY - 4, 195, tableEndY - 4);
  let finalY = tableEndY;

  // If summary + signature won't fit on the current page, move to a new page
  if (finalY + 60 > 280) {
    doc.addPage();
    finalY = 92;
  }

  // Draw Narration on the Left
  if (bill.narration) {
    const narrX = 15;
    const narrWidth = 100;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(13, 33, 55);
    doc.text('Narration / Remarks:', narrX, finalY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(61, 79, 99);
    const splitNarr = doc.splitTextToSize(bill.narration, narrWidth);
    doc.text(splitNarr, narrX, finalY + 4.5);
  }

  // Draw Summary Box on the Right
  const boxX = 125;
  const boxWidth = 70;
  const rowHeight = 6.5;
  let currentY = finalY;

  const drawSummaryRow = (label: string, value: string, isTotal: boolean = false) => {
    doc.setFont('helvetica', isTotal ? 'bold' : 'normal');
    doc.setFontSize(isTotal ? 9.5 : 8.5);
    doc.setTextColor(isTotal ? 13 : 61, isTotal ? 33 : 79, isTotal ? 55 : 99);
    doc.text(label, boxX, currentY);
    doc.text(value, boxX + boxWidth, currentY, { align: 'right' });
    currentY += rowHeight;
  };

  drawSummaryRow('Base Value:', fmtAmt(bill.bill_base_value));
  drawSummaryRow('CGST:', fmtAmt(bill.cgst));
  drawSummaryRow('SGST:', fmtAmt(bill.sgst));
  drawSummaryRow('Round Off:', fmtAmt(bill.round_off));

  // Gold line separator before Total
  doc.setDrawColor(200, 149, 42);
  doc.setLineWidth(0.5);
  doc.line(boxX, currentY - 1.5, boxX + boxWidth, currentY - 1.5);

  currentY += 2.5;

  drawSummaryRow('Grand Total (INR):', fmtAmt(bill.total_bill_value), true);

  // Signature Block
  const sigY = Math.max(currentY + 16, 245);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(13, 33, 55);
  doc.text('________________________', 195, sigY, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Authorized Signatory', 195, sigY + 6, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(61, 79, 99);
  doc.text('Irc Multimodal Haldia Private Limited', 195, sigY + 11, { align: 'right' });

  // Add header on pages 2+ and footer on ALL pages
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);

    // Full banner header on page 2+ (page 1 already has it)
    if (i > 1) {
      doc.setFillColor(13, 33, 55);
      doc.rect(0, 0, 210, 48, 'F');
      doc.setFillColor(10, 27, 46);
      doc.triangle(120, 0, 160, 0, 120, 48, 'F');
      if (logoImg) {
        doc.addImage(logoImg, 'JPEG', 15, 12, 22, 22);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.setTextColor(255, 255, 255);
      doc.text('Irc Multimodal Haldia Private Limited', 42, 14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(175, 195, 220);
      doc.text('IRC House, 1 St, 1 Sunyat Sen Street', 42, 19);
      doc.text('Kolkata, Poddar Court', 42, 23);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(200, 149, 42);
      doc.text('GSTIN/UIN: 19AAGCI5670M1ZY', 42, 28);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(175, 195, 220);
      doc.text('PAN/IT No: AAGC15670M  |  State: West Bengal (Code: 19)', 42, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(139, 174, 212);
      doc.text('TAX INVOICE', 195, 20, { align: 'right' });
      doc.setFillColor(200, 149, 42);
      doc.rect(0, 48, 210, 1.5, 'F');

      // Repeat BILL TO & INVOICE metadata on page 2+
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(138, 155, 176);
      doc.text('BILL TO:', 15, metaY);
      doc.text('INVOICE DATE:', 120, metaY);
      doc.text('INVOICE NO:', 120, metaY + 6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(28, 43, 58);
      doc.text(bill.party_name || '', 15, metaY + 6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(28, 43, 58);
      doc.text(formatToDDMMYYYY(bill.bill_date), 195, metaY, { align: 'right' });
      doc.text(bill.voucher_number || '', 195, metaY + 6, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(61, 79, 99);
      doc.text(bill.address || '', 15, metaY + 11);
      if (bill.gst_number) {
        doc.text(`GSTIN/UIN: ${bill.gst_number}`, 15, metaY + 16);
      }
      if (panStateText) {
        doc.text(panStateText, 15, metaY + 21);
      }
      doc.setDrawColor(232, 236, 240);
      doc.setLineWidth(0.5);
      doc.line(15, metaY + 25, 195, metaY + 25);
    }

    // Footer on every page
    const footerY = 287;
    doc.setDrawColor(232, 236, 240);
    doc.setLineWidth(0.5);
    doc.line(15, footerY - 5, 195, footerY - 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(138, 155, 176);
    doc.text('IRC GROUP  |  Maritime Services & Logistics', 15, footerY);
    doc.text(`Page ${i} of ${totalPages}  |  This is a computer-generated invoice.`, 195, footerY, { align: 'right' });
  }

  doc.save(`${bill.voucher_number || 'bill'}.pdf`);
};
