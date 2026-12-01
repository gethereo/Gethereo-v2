/** A WhatsApp link that opens a chat picker with the address ready to send (works on phones and in WhatsApp Web). */
export function whatsappShare(url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(url)}`
}
