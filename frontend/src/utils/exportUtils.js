// src/utils/exportUtils.js
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import autoTable from 'jspdf-autotable';
import { jsPDF } from 'jspdf';

// Use your logo (Base64 string or public URL)
const LOGO_BASE64 = "data:image/png;base64,..."; // Add your MiBOT logo base64 here

export const handleExcelExport = async (data) => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Infrastructure Report');

    // 1. Add Summary Section
    worksheet.mergeCells('A1:E1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'MiBOT VENTURES - INFRASTRUCTURE REPORT';
    titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF1E293B' } };
    titleCell.alignment = { horizontal: 'center' };

    worksheet.addRow(['Generated:', new Date().toLocaleString()]);
    worksheet.addRow(['Total Assets:', data.length]);
    worksheet.addRow([]); // Spacer

    // 2. Define Columns
    worksheet.columns = [
        { header: 'LOCATION NAME', key: 'name', width: 35 },
        { header: 'REGION', key: 'region', width: 15 },
        { header: 'SITES', key: 'sites', width: 10 },
        { header: 'FLEET (UGVs)', key: 'rovers', width: 15 },
        { header: 'STATUS', key: 'health', width: 15 },
    ];

    // 3. Add & Style Data
    data.forEach(item => {
        const row = worksheet.addRow(item);
        row.alignment = { vertical: 'middle' };
    });

    // 4. Global Header Styling
    const headerRow = worksheet.getRow(5);
    headerRow.height = 25;
    headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } }; // Blue-600
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
        cell.border = { bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } } };
    });

    // 5. Alternate Row Colors & Status Formatting
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 5) {
            if (rowNumber % 2 === 0) {
                row.eachCell(cell => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
                });
            }
            // Color code the status column
            const statusCell = row.getCell(5);
            if (statusCell.value === 'Healthy') statusCell.font = { color: { argb: 'FF059669' }, bold: true };
            if (statusCell.value === 'Warning') statusCell.font = { color: { argb: 'FFD97706' }, bold: true };
            if (statusCell.value === 'Offline') statusCell.font = { color: { argb: 'FFDC2626' }, bold: true };
        }
    });

    const buffer = await workbook.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), 'MiBOT_Infrastructure_Report.xlsx');
};

export const handlePDFExport = (data) => {
    const doc = new jsPDF();
    const bluePrimary = [37, 99, 235]; // #2563eb
    const slateDark = [30, 41, 59];   // #1e293b

    // Header Background
    doc.setFillColor(...slateDark);
    doc.rect(0, 0, 210, 40, 'F');

    // Add Company Title (Since logo isn't a string here yet)
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.text("MiBOT", 14, 20);

    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text("VENTURES INDIA PVT LTD", 14, 25);

    // Meta Info
    doc.setFontSize(10);
    doc.text("INFRASTRUCTURE STATUS REPORT", 140, 20);
    doc.setFontSize(8);
    doc.text(`DATE: ${new Date().toLocaleDateString()}`, 140, 25);

    const tableColumn = ["HUB NAME", "REGION", "SITES", "FLEET SIZE", "HEALTH STATUS"];
    const tableRows = data.map(loc => [
        loc.name.toUpperCase(),
        loc.region,
        loc.sites,
        `${loc.rovers} UGVs`,
        loc.health
    ]);

    autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: 50,
        margin: { left: 14, right: 14 },
        theme: 'striped',
        headStyles: {
            fillColor: bluePrimary,
            fontSize: 9,
            halign: 'center',
            cellPadding: 4
        },
        bodyStyles: {
            fontSize: 9,
            textColor: [51, 65, 85],
            cellPadding: 4
        },
        columnStyles: {
            2: { halign: 'center' },
            3: { halign: 'center' },
            4: { fontStyle: 'bold' }
        },
        didParseCell: function (data) {
            // Add custom coloring to the Status column
            if (data.section === 'body' && data.column.index === 4) {
                const status = data.cell.raw;
                if (status === 'Healthy') data.cell.styles.textColor = [5, 150, 105];
                if (status === 'Warning') data.cell.styles.textColor = [217, 119, 6];
                if (status === 'Offline') data.cell.styles.textColor = [220, 38, 38];
            }
        }
    });

    // Footer
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150);
        doc.text(`MiBOT Confidential - Page ${i} of ${pageCount}`, 105, 285, { align: 'center' });
    }

    doc.save("MiBOT_Infrastructure_Status.pdf");
};