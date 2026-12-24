// Draws every icon size. Run from the repo root: swift scripts/make-icons.swift
import AppKit

func draw(_ size: Int, to path: String) {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4,
                             hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  let k = CGFloat(size) / 100 // the drawing uses a 100 x 100 grid
  func rounded(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ r: CGFloat) -> NSBezierPath {
    NSBezierPath(roundedRect: NSRect(x: x * k, y: y * k, width: w * k, height: h * k), xRadius: r * k, yRadius: r * k)
  }
  NSColor(srgbRed: 0.10, green: 0.42, blue: 0.80, alpha: 1).setFill()
  rounded(6, 6, 88, 88, 20).fill()

  // Download arrow
  NSColor.white.setStroke()
  let arrow = NSBezierPath()
  arrow.lineWidth = 9 * k; arrow.lineCapStyle = .round; arrow.lineJoinStyle = .round
  arrow.move(to: NSPoint(x: 50 * k, y: 83 * k)); arrow.line(to: NSPoint(x: 50 * k, y: 50 * k))
  arrow.move(to: NSPoint(x: 34 * k, y: 64 * k)); arrow.line(to: NSPoint(x: 50 * k, y: 48 * k)); arrow.line(to: NSPoint(x: 66 * k, y: 64 * k))
  arrow.stroke()

  // Red "PDF" label
  let label = NSRect(x: 20, y: 13, width: 60, height: 27)
  NSColor(srgbRed: 0.85, green: 0.12, blue: 0.13, alpha: 1).setFill()
  rounded(label.minX, label.minY, label.width, label.height, 7).fill()
  let font = NSFont.systemFont(ofSize: 24 * k, weight: .heavy)
  let text = NSAttributedString(string: "PDF", attributes: [.font: font, .foregroundColor: NSColor.white])
  text.draw(at: NSPoint(x: label.midX * k - text.size().width / 2, y: label.midY * k - font.capHeight / 2 + font.descender))

  NSGraphicsContext.current?.flushGraphics()
  try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: path))
}

for size in [48, 96, 128, 256, 512] { draw(size, to: "extension/icons/icon-\(size).png") }
let app = "Skip ePDF/Skip ePDF"
for points in [16, 32, 128, 256, 512] {
  for scale in [1, 2] { draw(points * scale, to: "\(app)/Assets.xcassets/AppIcon.appiconset/mac-icon-\(points)@\(scale)x.png") }
}
draw(512, to: "\(app)/Resources/Icon.png")
