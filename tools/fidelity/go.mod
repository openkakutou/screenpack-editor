module fidelity

go 1.26.1

require (
	github.com/openkakutou/screenpack v0.13.0
	golang.org/x/image v0.48.0
)

require (
	github.com/santhosh-tekuri/jsonschema/v6 v6.0.3 // indirect
	github.com/tailscale/hujson v0.0.0-20260727124030-b80ff77dac4f // indirect
	golang.org/x/sys v0.50.0 // indirect
	golang.org/x/text v0.44.0 // indirect
)

// The sibling checkout: the library is not on a registry yet.
replace github.com/openkakutou/screenpack => ../../../screenpack
