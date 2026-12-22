"""Create training PDFs and matching drawing DWGs for development:workflow."""
from pathlib import Path
import json
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from reportlab.pdfgen import canvas

converter = shutil.which("dwgadd")
if converter is None:
    sys.exit("GNU LibreDWG (dwgadd) is required to create the development drawings.")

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
drawing_stages = {"InitialDesign", "MallSigned", "Construction", "ProductionOrder"}
plan = [(192, 95, 255, 170)] + [(x, y, 61, 31) for y in (130, 199) for x in (228, 289, 350)]
training_note = "Training record only. Not for construction, approval or manufacturing."


def write_dwg(path, title, note):
    # The PDF's 255 by 170 unit outline represents a 6000 by 4000 mm footprint.
    millimeters = 6000 / 255

    def point(x, y):
        return f"({(x - 192) * millimeters:.3f} {(y - 95) * millimeters:.3f} 0)"

    commands = ["HEADER.INSUNITS = 4"]
    for x, y, width, height in plan:
        corners = [point(x, y), point(x + width, y), point(x + width, y + height), point(x, y + height)]
        commands.extend(f"line {start} {end}" for start, end in zip(corners, corners[1:] + corners[:1]))
    for text, x, y, height in (
        ("PROJECTNEST   /   DEVELOPMENT", 40, 376, 11),
        (title, 40, 330, 24),
        (note, 40, 305, 12),
        ("6.0 m", 303, 73, 12),
        ("4.0 m", 458, 176, 12),
        (training_note, 40, 34, 10),
    ):
        commands.append(f"text {json.dumps(text)} {point(x, y)} {height * millimeters:.3f}")

    with TemporaryDirectory(dir=path.parent) as scratch:
        instructions = Path(scratch) / "drawing.add"
        output = Path(scratch) / path.name
        instructions.write_text("\n".join(commands) + "\n", encoding="ascii")
        subprocess.run([converter, "--as", "r2000", "-o", str(output), str(instructions)], check=True)
        output.replace(path)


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
    for x, y, width, height in plan:
        pdf.rect(x, y, width, height)
    pdf.drawCentredString(320, 73, "6.0 m")
    pdf.drawString(458, 176, "4.0 m")
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(40, 34, training_note)
    pdf.save()
    if key in drawing_stages:
        write_dwg(target / (key + ".dwg"), title, note)
