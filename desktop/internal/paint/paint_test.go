package paint

import (
	"image"
	"io/fs"
	"testing"

	"github.com/openkakutou/screenpack"
	"github.com/openkakutou/screenpack/view"
)

func newPainter(t *testing.T) (*Painter, *view.Pack) {
	t.Helper()
	sp, err := screenpack.Load(screenpack.DefaultFS())
	if err != nil {
		t.Fatal(err)
	}
	p, err := view.NewPack(sp, sp, screenpack.DefaultFS(), screenpack.DefaultFS())
	if err != nil {
		t.Fatal(err)
	}
	return New(p, [2]fs.FS{screenpack.DefaultFS(), screenpack.DefaultFS()}), p
}

func bright(img *image.RGBA, r image.Rectangle) int {
	n := 0
	for y := r.Min.Y; y < r.Max.Y; y++ {
		for x := r.Min.X; x < r.Max.X; x++ {
			c := img.RGBAAt(x, y)
			if c.R > 200 && c.G > 190 && c.B > 170 {
				n++
			}
		}
	}
	return n
}

func part(t *testing.T, d *view.Drawing, id string) image.Rectangle {
	t.Helper()
	for _, p := range d.Parts {
		if p.ID == id {
			return image.Rect(int(p.X), int(p.Y), int(p.X+p.W), int(p.Y+p.H))
		}
	}
	t.Fatalf("no part %q", id)
	return image.Rectangle{}
}

func TestRender_PaintsTheLogoOfTheTitleWhereTheLayoutPutsIt(t *testing.T) {
	painter, p := newPainter(t)
	d, err := p.Draw("title", 800, 450, 5000)
	if err != nil {
		t.Fatal(err)
	}

	img := painter.Render(d)

	if img.Bounds().Dx() != 800 || img.Bounds().Dy() != 450 {
		t.Fatalf("size %v", img.Bounds())
	}
	if n := bright(img, part(t, d, "title/logo")); n < 800 {
		t.Errorf("%d light pixels in the logo's box: the lettering is not there", n)
	}
	if n := bright(img, image.Rect(0, 300, 100, 440)); n != 0 {
		t.Errorf("%d light pixels in a corner nothing is drawn in", n)
	}
}

func TestRender_BackgroundIsNotBlack(t *testing.T) {
	painter, p := newPainter(t)
	d, _ := p.Draw("title", 800, 450, 5000)

	c := painter.Render(d).RGBAAt(5, 5)

	if c.R == 0 && c.G == 0 && c.B == 0 {
		t.Error("the background picture was not painted")
	}
}

func TestRender_StandsAPanelInForEachPortrait(t *testing.T) {
	painter, p := newPainter(t)
	d, _ := p.Draw("versus", 800, 450, 5000)
	img := painter.Render(d)
	box := part(t, d, "versus/portrait/p1")
	inside := img.RGBAAt(box.Min.X+box.Dx()/2, box.Min.Y+box.Dy()*3/4)
	outside := img.RGBAAt(box.Min.X-2, box.Min.Y+box.Dy()*3/4)

	if inside == outside {
		t.Errorf("the portrait's panel is not painted: %v inside, %v outside", inside, outside)
	}
}

func TestRender_RoundsTheCornersOfARectangle(t *testing.T) {
	painter, p := newPainter(t)
	d := &view.Drawing{Width: 40, Height: 40, Ops: []view.Op{{Kind: view.OpRect, X: 0, Y: 0, W: 40, H: 40, Radius: 10, Color: view.Color{R: 1, G: 1, B: 1, A: 1}}}}
	_ = p

	img := painter.Render(d)

	if c := img.RGBAAt(0, 0); c.R != 0 {
		t.Errorf("corner is %v, want left black by the rounding", c)
	}
	if c := img.RGBAAt(20, 20); c.R != 255 {
		t.Errorf("centre is %v, want white", c)
	}
}
