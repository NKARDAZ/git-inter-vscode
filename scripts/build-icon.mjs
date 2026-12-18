import { execFileSync } from "node:child_process";
import sharp from "sharp";

execFileSync("git-inter", ["sync"], { stdio: "inherit" });
await sharp("images/logo.svg", { density: 384 })
	.resize(256, 256)
	.png()
	.toFile("images/logo.png");
console.log("Built images/logo.png from the synchronized images/logo.svg.");
