{
  # The tools for this repository: `nix develop`, or direnv (`.envrc`).
  description = "polyphony: convert and share playlists in the browser";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs =
    { nixpkgs, ... }:
    let
      systems = [
        "aarch64-darwin"
        "aarch64-linux"
        "x86_64-linux"
      ];
      forAllSystems = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      devShells = forAllSystems (pkgs: {
        default = pkgs.mkShellNoCC {
          packages = [
            pkgs.bun
            pkgs.static-web-server
            pkgs.prettier
            pkgs.nixfmt
            pkgs.just
            pkgs.jq
            pkgs.taplo
            pkgs.treefmt
          ];
        };
      });
    };
}
