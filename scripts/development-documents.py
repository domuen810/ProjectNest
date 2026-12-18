"""Create labelled PDF attachments for development:workflow only."""
from pathlib import Path
import sys
from reportlab.pdfgen import canvas

target = Path(sys.argv[1])
target.mkdir(parents=True, exist_ok=True)
documents = {
    "Brand": ("Counter finishes", "Oak veneer, satin brass trim and warm white lighting."),
    "Mall": ("Tenancy plan", "Orchid District Central  /  Shop ODC165  /  Ground floor"),
    "Measurement": ("Site measurement", "Clear width 6.0 m  /  Depth 4.0 m  /  Net area 24.0 sqm"),
    "InitialDesign": ("Initial design", "Central island with two display runs and a customer service point."),
    "MallSigned": ("Mall review", "Maintain a clear perimeter around both display runs."),
    "Construction": ("Construction plan", "Two plinths with concealed cable access from the centre."),
    "ProductionOrder": ("Production plan", "Build two display runs in three transportable modules each."),
}
for key, (title, note) in documents.items():
    pdf = canvas.Canvas(str(target / (key + ".pdf")), pagesize=(640, 420), invariant=True)
    pdf.setTitle(title)
    pdf.setFillColorRGB(1, 1, 1)
    pdf.rect(0, 0, 640, 420, fill=1, stroke=0)
    pdf.setFillColorRGB(0.1, 0.1, 0.12)
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(40, 376, "PROJECTNEST   /   DEVELOPMENT")
    pdf.setFont("Helvetica-Bold", 24)
    pdf.drawString(40, 330, title)
    pdf.setFont("Helvetica", 12)
    pdf.drawString(40, 305, note)
    pdf.rect(192, 95, 255, 170)
    for y in (130, 199):
        for x in (228, 289, 350):
            pdf.rect(x, y, 61, 31)
    pdf.drawCentredString(320, 73, "6.0 m")
    pdf.drawString(458, 176, "4.0 m")
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(40, 34, "Training record only. Not for construction, approval or manufacturing.")
    pdf.save()
