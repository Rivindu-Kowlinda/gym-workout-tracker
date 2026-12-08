import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { preview } from 'vite'

const [address, certificate, privateKey] = process.argv.slice(2)
const interfaces = Object.values(networkInterfaces()).flat().filter(Boolean)
const privateLAN =
  address && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)
if (
  !privateLAN ||
  !interfaces.some((i) => i.address === address) ||
  !certificate ||
  !privateKey
) {
  console.error(
    'Usage: npm run iphone -- <private LAN IPv4 address> <certificate.pem> <private-key.pem>',
  )
  process.exit(1)
}
const server = await preview({
  preview: {
    host: address,
    port: 5174,
    strictPort: true,
    https: {
      cert: await readFile(certificate),
      key: await readFile(privateKey),
    },
  },
})
server.printUrls()
