// Package paint draws a screen laid out by the screenpack library (a list of rects, image regions and text
// runs) into an image, with no GUI toolkit: the desktop editor shows the result, and a test can read its pixels.
package paint

import (
	"image"
	"image/color"
	"image/draw"
	"io/fs"
	"math"

	_ "image/png" // registers PNG for the screenpack's pictures
	// WebP too, as the library accepts it.
	_ "golang.org/x/image/webp"

	"golang.org/x/image/font"
	"golang.org/x/image/math/fixed"

	"github.com/openkakutou/screenpack/view"
)

// Painter reads the pictures a drawing names from the screenpack's folder (source 0) and from the
// default screenpack (source 1), once each.
type Painter struct {
	pack   *view.Pack
	assets [2]fs.FS
	images map[view.Asset]image.Image
}

// New makes a painter of drawings laid out by pack, whose pictures are in assets.
func New(pack *view.Pack, assets [2]fs.FS) *Painter {
	return &Painter{pack: pack, assets: assets, images: map[view.Asset]image.Image{}}
}

func (p *Painter) image(asset view.Asset) image.Image {
	if img, seen := p.images[asset]; seen {
		return img
	}
	var img image.Image
	if file, err := p.assets[asset.Source].Open(asset.Path); err == nil {
		decoded, _, err := image.Decode(file)
		file.Close()
		if err == nil {
			img = decoded
		}
	}
	p.images[asset] = img
	return img
}

func blend(dst *image.RGBA, x, y int, c view.Color, share float64) {
	if x < 0 || y < 0 || x >= dst.Bounds().Dx() || y >= dst.Bounds().Dy() {
		return
	}
	a := float64(c.A) * share
	at := dst.PixOffset(x, y)
	for i, v := range [3]float32{c.R, c.G, c.B} {
		dst.Pix[at+i] = uint8(math.Round(float64(dst.Pix[at+i])*(1-a) + float64(v)*255*a))
	}
	dst.Pix[at+3] = 255
}

// Render paints the drawing, later ops over earlier ones, on a black picture. A portrait is a panel with a
// head and shoulders: a screenpack has no character to show.
func (p *Painter) Render(d *view.Drawing) *image.RGBA {
	dst := image.NewRGBA(image.Rect(0, 0, d.Width, d.Height))
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.Black), image.Point{}, draw.Src)
	for _, op := range d.Ops {
		switch op.Kind {
		case view.OpRect:
			p.rect(dst, op)
		case view.OpImage:
			p.picture(dst, op)
		case view.OpText:
			p.text(dst, op, d.Glyphs)
		case view.OpPortrait:
			portrait(dst, op)
		}
	}
	return dst
}

func (p *Painter) rect(dst *image.RGBA, op view.Op) {
	radius := float64(op.Radius)
	for y := int(math.Floor(float64(op.Y))); y < int(math.Ceil(float64(op.Y+op.H))); y++ {
		for x := int(math.Floor(float64(op.X))); x < int(math.Ceil(float64(op.X+op.W))); x++ {
			if radius > 0 && !inside(float64(x)+0.5, float64(y)+0.5, op, radius) {
				continue
			}
			blend(dst, x, y, op.Color, 1)
		}
	}
}

// inside says whether a point is in a rounded rectangle.
func inside(px, py float64, op view.Op, r float64) bool {
	left, top, right, bottom := float64(op.X), float64(op.Y), float64(op.X+op.W), float64(op.Y+op.H)
	cx := math.Max(left+r, math.Min(px, right-r))
	cy := math.Max(top+r, math.Min(py, bottom-r))
	return (px-cx)*(px-cx)+(py-cy)*(py-cy) <= r*r
}

func (p *Painter) picture(dst *image.RGBA, op view.Op) {
	img := p.image(op.Asset)
	if img == nil || op.W <= 0 || op.H <= 0 {
		return
	}
	b := img.Bounds()
	for y := int(math.Floor(float64(op.Y))); y < int(math.Ceil(float64(op.Y+op.H))); y++ {
		for x := int(math.Floor(float64(op.X))); x < int(math.Ceil(float64(op.X+op.W))); x++ {
			u := float64(op.U0) + (float64(x)+0.5-float64(op.X))/float64(op.W)*float64(op.U1-op.U0)
			v := float64(op.V0) + (float64(y)+0.5-float64(op.Y))/float64(op.H)*float64(op.V1-op.V0)
			u, v = u-math.Floor(u), v-math.Floor(v) // past 1 the picture repeats
			r, g, bl, a := img.At(b.Min.X+int(u*float64(b.Dx())), b.Min.Y+int(v*float64(b.Dy()))).RGBA()
			if a == 0 {
				continue
			}
			c := view.Color{R: float32(r) / float32(a), G: float32(g) / float32(a), B: float32(bl) / float32(a), A: float32(a) / 65535 * op.Color.A}
			blend(dst, x, y, c, 1)
		}
	}
}

func (p *Painter) text(dst *image.RGBA, op view.Op, glyphs []view.Glyph) {
	face := p.pack.Face(op.Font, op.Px)
	if face == nil {
		return
	}
	src := image.NewUniform(color.NRGBA{uint8(op.Color.R * 255), uint8(op.Color.G * 255), uint8(op.Color.B * 255), uint8(op.Color.A * 255)})
	drawer := font.Drawer{Dst: dst, Src: src, Face: face}
	for _, g := range glyphs[op.First : op.First+op.N] {
		drawer.Dot = fixed.Point26_6{X: fixed.Int26_6((op.X + g.X) * 64), Y: fixed.Int26_6(op.Y * 64)}
		drawer.DrawString(string(g.R))
	}
}

func portrait(dst *image.RGBA, op view.Op) {
	for y := int(op.Y); y < int(op.Y+op.H); y++ {
		for x := int(op.X); x < int(op.X+op.W); x++ {
			fx, fy := (float64(x)-float64(op.X))/float64(op.W), (float64(y)-float64(op.Y))/float64(op.H)
			share := 0.16
			dx, dy := fx-0.5, fy-0.34
			if dx*dx*9+dy*dy*6 < 0.18 || (fy > 0.62 && math.Abs(fx-0.5) < 0.2+(fy-0.62)*1.3) {
				share = 0.34
			}
			blend(dst, x, y, view.Color{R: 1, G: 1, B: 1, A: 1}, share)
		}
	}
}
