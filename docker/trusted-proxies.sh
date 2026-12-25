#!/bin/sh
# Writes the proxies that nginx believes, before it starts. Follows the rules that guardian-server has for the
# same variable. nginx itself would look up names and accept ports, and only warn about 10.1.2.3/8.
set -eu

umask 022
printf '%s ' "${GUARDIAN_TRUSTED_PROXIES:-}" | tr '\n' ' ' | awk '
function stop(problem) {
  print "GUARDIAN_TRUSTED_PROXIES: " problem > "/dev/stderr"
  exit 1
}

# Fills bytes with an IPv4 address from the given place on.
function read4(text, bytes, from,    parts, i) {
  if (split(text, parts, ".") != 4) return 0
  for (i = 1; i <= 4; i++) {
    if (parts[i] !~ /^(0|[1-9][0-9]?[0-9]?)$/ || parts[i] > 255) return 0
    bytes[from + i - 1] = parts[i] + 0
  }
  return 1
}

function hex(text,    value, i) {
  value = 0
  for (i = 1; i <= length(text); i++) value = value * 16 + index("0123456789abcdef", substr(text, i, 1)) - 1
  return value
}

# Reads the groups on one side of "::". Returns how many bytes they have, or -1.
function groups(text, bytes, mayEndWith4,    parts, count, size, i) {
  if (text == "") return 0
  count = split(text, parts, ":")
  size = 0
  for (i = 1; i <= count; i++) {
    if (mayEndWith4 && i == count && index(parts[i], ".")) {
      if (!read4(parts[i], bytes, size)) return -1
      size += 4
    } else {
      if (parts[i] !~ /^[0-9a-f][0-9a-f]?[0-9a-f]?[0-9a-f]?$/) return -1
      bytes[size] = int(hex(parts[i]) / 256)
      bytes[size + 1] = hex(parts[i]) % 256
      size += 2
    }
  }
  return size
}

function read6(text, bytes,    gap, front, back, head, tail, i) {
  text = tolower(text)
  gap = index(text, "::")
  if (!gap) return groups(text, bytes, 1) == 16
  front = groups(substr(text, 1, gap - 1), head, 0)
  back = groups(substr(text, gap + 2), tail, 1)
  if (front < 0 || back < 0 || front + back > 14) return 0
  for (i = 0; i < 16; i++) bytes[i] = 0
  for (i = 0; i < front; i++) bytes[i] = head[i]
  for (i = 0; i < back; i++) bytes[16 - back + i] = tail[i]
  return 1
}

# An IPv4 address that is written as IPv6. nginx would never find it equal to the IPv4 address.
function isMapped(bytes,    i) {
  for (i = 0; i < 10; i++) if (bytes[i] != 0) return 0
  return bytes[10] == 255 && bytes[11] == 255
}

function write(bytes, size,    text, i) {
  text = ""
  if (size == 4) return bytes[0] "." bytes[1] "." bytes[2] "." bytes[3]
  for (i = 0; i < 16; i += 2) text = text (i ? ":" : "") sprintf("%x", bytes[i] * 256 + bytes[i + 1])
  return text
}

function check(entry,    slash, address, prefix, bytes, start, size, shift, i, bits, inside) {
  slash = index(entry, "/")
  address = slash ? substr(entry, 1, slash - 1) : entry
  size = index(address, ":") ? 16 : 4
  if (!(size == 4 ? read4(address, bytes, 0) : read6(address, bytes))) stop("\"" address "\" is not an IP address")
  shift = 0
  if (size == 16 && isMapped(bytes)) {
    for (i = 0; i < 4; i++) bytes[i] = bytes[12 + i]
    size = 4
    shift = 96
  }
  prefix = slash ? substr(entry, slash + 1) : size * 8 + shift
  # Subtracting makes it a number. As texts, "9" would be more than "32".
  bits = prefix - shift
  if (prefix !~ /^[0-9][0-9]?[0-9]?$/ || bits < 0 || bits > size * 8)
    stop("/" prefix " is not a valid length for " address)
  prefix = bits
  inside = 0
  for (i = 0; i < size; i++) {
    bits = prefix - i * 8
    bits = 2 ^ (8 - (bits < 0 ? 0 : bits > 8 ? 8 : bits))
    start[i] = bytes[i] - bytes[i] % bits
    if (start[i] != bytes[i]) inside = 1
  }
  if (inside)
    stop(entry " is inside a range. Use " write(start, size) "/" prefix " for the range or " write(bytes, size) " for the address")
  return write(bytes, size) "/" prefix
}

{
  gsub(/[ \t\r]*,[ \t\r]*/, ",")
  gsub(/^[ \t\r]+|[ \t\r]+$/, "")
  if ($0 == "") next
  count = split($0, entries, ",")
  output = ""
  for (n = 1; n <= count; n++) output = output "set_real_ip_from " check(entries[n]) ";\n"
  # From the end of the header, the first address that is not such a proxy counts.
  printf "%sreal_ip_header X-Forwarded-For;\nreal_ip_recursive on;\n", output
}
' > /tmp/trusted-proxies.conf
