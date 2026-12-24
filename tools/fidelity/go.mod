module fidelity

go 1.26.1

require github.com/openkakutou/screenpack v0.13.0

// The sibling checkout: the library is not on a registry yet.
replace github.com/openkakutou/screenpack => ../../../screenpack
