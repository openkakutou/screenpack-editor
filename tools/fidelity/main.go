// A scratch rasteriser: paints a draw list of screenpack/view to a PNG, to compare with the game's captures.
package main

import (
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"io/fs"
	"math"
	"os"

	"github.com/openkakutou/screenpack"
	"github.com/openkakutou/screenpack/view"
	"golang.org/x/image/font"
	"golang.org/x/image/math/fixed"
)

var assets = screenpack.DefaultFS()
var images = map[string]image.Image{}

func load(path string) image.Image {
	if img, ok := images[path]; ok {
		return img
	}
	f, err := assets.Open(path)
	if err != nil {
		images[path] = nil
		return nil
	}
	defer f.Close()
	img, _, err := image.Decode(f)
	if err != nil {
		img = nil
	}
	images[path] = img
	return img
}

func blend(dst *image.RGBA, x, y int, c view.Color, cover float64) {
	if x < 0 || y < 0 || x >= dst.Bounds().Dx() || y >= dst.Bounds().Dy() {
		return
	}
	a := float64(c.A) * cover
	o := dst.PixOffset(x, y)
	for i, v := range [3]float32{c.R, c.G, c.B} {
		old := float64(dst.Pix[o+i])
		dst.Pix[o+i] = uint8(math.Round(old*(1-a) + float64(v)*255*a))
	}
	dst.Pix[o+3] = 255
}

func render(pack *view.Pack, list *view.DrawList, w, h int) *image.RGBA {
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.RGBA{0, 0, 0, 255}), image.Point{}, draw.Src)
	for _, op := range list.Ops {
		switch op.Kind {
		case view.OpRect:
			for y := int(math.Floor(float64(op.Y))); y < int(math.Ceil(float64(op.Y+op.H))); y++ {
				for x := int(math.Floor(float64(op.X))); x < int(math.Ceil(float64(op.X+op.W))); x++ {
					blend(dst, x, y, op.Color, 1)
				}
			}
		case view.OpImage:
			img := load(op.Asset.Path)
			if img == nil {
				continue
			}
			b := img.Bounds()
			for y := int(math.Floor(float64(op.Y))); y < int(math.Ceil(float64(op.Y+op.H))); y++ {
				for x := int(math.Floor(float64(op.X))); x < int(math.Ceil(float64(op.X+op.W))); x++ {
					u := float64(op.U0) + (float64(x)+0.5-float64(op.X))/float64(op.W)*float64(op.U1-op.U0)
					v := float64(op.V0) + (float64(y)+0.5-float64(op.Y))/float64(op.H)*float64(op.V1-op.V0)
					u, v = u-math.Floor(u), v-math.Floor(v)
					sx, sy := b.Min.X+int(u*float64(b.Dx())), b.Min.Y+int(v*float64(b.Dy()))
					r, g, bl, a := img.At(sx, sy).RGBA()
					c := view.Color{R: float32(r) / float32(a+1) * 1, G: float32(g) / float32(a+1), B: float32(bl) / float32(a+1), A: float32(a) / 65535 * op.Color.A}
					if a == 0 {
						continue
					}
					c.R, c.G, c.B = float32(r)/float32(a), float32(g)/float32(a), float32(bl)/float32(a)
					blend(dst, x, y, c, 1)
				}
			}
		case view.OpText:
			face := pack.Face(op.Font, op.Px)
			if face == nil {
				continue
			}
			d := font.Drawer{Dst: dst, Src: image.NewUniform(color.NRGBA{uint8(op.Color.R * 255), uint8(op.Color.G * 255), uint8(op.Color.B * 255), uint8(op.Color.A * 255)}), Face: face}
			for _, g := range list.Glyphs[op.First : op.First+op.N] {
				d.Dot = fixed.P(0, 0)
				d.Dot.X = fixed.I(0) + fixed.Int26_6((op.X+g.X)*64)
				d.Dot.Y = fixed.Int26_6(op.Y * 64)
				d.DrawString(string(g.R))
			}
		}
	}
	return dst
}

func save(name string, img image.Image) {
	f, _ := os.Create(name)
	defer f.Close()
	png.Encode(f, img)
}

func main() {
	sp, err := screenpack.Load(screenpack.DefaultFS())
	if err != nil {
		panic(err)
	}
	pack, err := view.NewPack(sp, sp, screenpack.DefaultFS(), screenpack.DefaultFS())
	if err != nil {
		panic(err)
	}
	_ = fs.ValidPath
	out := os.Args[1]
	w, h := 960, 720
	l := view.NewLayout(pack)
	v := view.View{W: w, H: h}
	for _, c := range cases() {
		var list view.DrawList
		c.fill(l, &list, v)
		mine := fmt.Sprintf("%s/%s.png", out, c.name)
		save(mine, render(pack, &list, w, h))
		if len(os.Args) > 2 && c.game != "" {
			compareInk(c.name, os.Args[2]+"/"+c.game+".png", mine, thr(), c.ignore)
		}
	}
}

func thr() float64 {
	var t float64 = 170
	if v := os.Getenv("THR"); v != "" {
		fmt.Sscan(v, &t)
	}
	return t
}

func init() {
	if os.Getenv("RED") != "" {
		for _, c := range [][4]string{{"title-menu", "v1", "380", "440"}, {"setup", "v6", "370", "410"}, {"options", "o0", "150", "210"}} {
			var y0, y1 int
			fmt.Sscan(c[2], &y0)
			fmt.Sscan(c[3], &y1)
			compareRed(c[0], "../gamecap/all/"+c[1]+".png", "out/"+c[0]+".png", y0, y1)
		}
		os.Exit(0)
	}
}
