(function (global) {
    "use strict";

    var HASH_NAME = "SHA-256";
    var HASH_BYTES = 32;
    var OAEP_OVERHEAD = 2 * HASH_BYTES + 2;

    var SHA256_K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];

    function rotateRight(value, shift) {
        return (value >>> shift) | (value << (32 - shift));
    }

    function sha256(bytes) {
        var H = [
            0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
            0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
        ];

        var length = bytes.length;
        var paddedLength = ((length + 9 + 63) >> 6) << 6;
        var padded = new Uint8Array(paddedLength);
        padded.set(bytes, 0);
        padded[length] = 0x80;

        var bitLength = length * 8;
        padded[paddedLength - 4] = (bitLength >>> 24) & 0xff;
        padded[paddedLength - 3] = (bitLength >>> 16) & 0xff;
        padded[paddedLength - 2] = (bitLength >>> 8) & 0xff;
        padded[paddedLength - 1] = bitLength & 0xff;

        var W = new Int32Array(64);
        for (var offset = 0; offset < paddedLength; offset += 64) {
            var t;
            for (t = 0; t < 16; t++) {
                var pos = offset + t * 4;
                W[t] = (padded[pos] << 24) | (padded[pos + 1] << 16) |
                    (padded[pos + 2] << 8) | padded[pos + 3];
            }
            for (t = 16; t < 64; t++) {
                var w15 = W[t - 15];
                var w2 = W[t - 2];
                var s0 = rotateRight(w15, 7) ^ rotateRight(w15, 18) ^ (w15 >>> 3);
                var s1 = rotateRight(w2, 17) ^ rotateRight(w2, 19) ^ (w2 >>> 10);
                W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
            }

            var a = H[0], b = H[1], c = H[2], d = H[3];
            var e = H[4], f = H[5], g = H[6], h = H[7];

            for (t = 0; t < 64; t++) {
                var S1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
                var ch = (e & f) ^ (~e & g);
                var temp1 = (h + S1 + ch + SHA256_K[t] + W[t]) | 0;
                var S0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
                var maj = (a & b) ^ (a & c) ^ (b & c);
                var temp2 = (S0 + maj) | 0;

                h = g;
                g = f;
                f = e;
                e = (d + temp1) | 0;
                d = c;
                c = b;
                b = a;
                a = (temp1 + temp2) | 0;
            }

            H[0] = (H[0] + a) | 0;
            H[1] = (H[1] + b) | 0;
            H[2] = (H[2] + c) | 0;
            H[3] = (H[3] + d) | 0;
            H[4] = (H[4] + e) | 0;
            H[5] = (H[5] + f) | 0;
            H[6] = (H[6] + g) | 0;
            H[7] = (H[7] + h) | 0;
        }

        var out = new Uint8Array(32);
        for (var i = 0; i < 8; i++) {
            out[i * 4] = (H[i] >>> 24) & 0xff;
            out[i * 4 + 1] = (H[i] >>> 16) & 0xff;
            out[i * 4 + 2] = (H[i] >>> 8) & 0xff;
            out[i * 4 + 3] = H[i] & 0xff;
        }
        return out;
    }

    function mgf1(seed, length) {
        var out = new Uint8Array(length);
        var filled = 0;
        var counter = 0;

        while (filled < length) {
            var block = new Uint8Array(seed.length + 4);
            block.set(seed, 0);
            block[seed.length] = (counter >>> 24) & 0xff;
            block[seed.length + 1] = (counter >>> 16) & 0xff;
            block[seed.length + 2] = (counter >>> 8) & 0xff;
            block[seed.length + 3] = counter & 0xff;

            var digest = sha256(block);
            var take = Math.min(digest.length, length - filled);
            out.set(digest.subarray(0, take), filled);

            filled += take;
            counter++;
        }
        return out;
    }

    function xorBytes(left, right) {
        var out = new Uint8Array(left.length);
        for (var i = 0; i < left.length; i++) {
            out[i] = left[i] ^ right[i];
        }
        return out;
    }

    function randomBytes(length) {
        if (!global.crypto || typeof global.crypto.getRandomValues !== "function") {
            throw new Error("当前浏览器不支持安全随机数，无法加密密码");
        }
        var bytes = new Uint8Array(length);
        global.crypto.getRandomValues(bytes);
        return bytes;
    }

    function readTLV(bytes, offset) {
        var tag = bytes[offset];
        var pos = offset + 1;
        var first = bytes[pos++];
        var length = first;

        if (first & 0x80) {
            var count = first & 0x7f;
            length = 0;
            for (var i = 0; i < count; i++) {
                length = (length << 8) | bytes[pos++];
            }
        }

        return { tag: tag, start: pos, length: length, end: pos + length };
    }

    function bytesToBigInt(bytes, start, length) {
        var hex = "";
        for (var i = 0; i < length; i++) {
            var value = bytes[start + i];
            hex += (value < 16 ? "0" : "") + value.toString(16);
        }
        return hex.length ? BigInt("0x" + hex) : BigInt(0);
    }

    function bigIntToBytes(value, length) {
        var hex = value.toString(16);
        while (hex.length < length * 2) {
            hex = "0" + hex;
        }
        if (hex.length > length * 2) {
            hex = hex.slice(hex.length - length * 2);
        }

        var out = new Uint8Array(length);
        for (var i = 0; i < length; i++) {
            out[i] = parseInt(hex.substr(i * 2, 2), 16);
        }
        return out;
    }

    function modPow(base, exponent, modulus) {
        var one = BigInt(1);
        var result = one;
        var value = base % modulus;
        var exp = exponent;

        while (exp > BigInt(0)) {
            if (exp & one) {
                result = (result * value) % modulus;
            }
            value = (value * value) % modulus;
            exp >>= one;
        }
        return result;
    }

    function parsePublicKey(der) {
        var outer = readTLV(der, 0);
        if (outer.tag !== 0x30) {
            throw new Error("公钥格式无效");
        }

        var algorithm = readTLV(der, outer.start);
        if (algorithm.tag !== 0x30) {
            throw new Error("公钥格式无效");
        }

        var bitString = readTLV(der, algorithm.end);
        if (bitString.tag !== 0x03) {
            throw new Error("公钥格式无效");
        }

        var rsaKey = readTLV(der, bitString.start + 1);
        if (rsaKey.tag !== 0x30) {
            throw new Error("公钥格式无效");
        }

        var modulus = readTLV(der, rsaKey.start);
        if (modulus.tag !== 0x02) {
            throw new Error("公钥格式无效");
        }

        var exponent = readTLV(der, modulus.end);
        if (exponent.tag !== 0x02) {
            throw new Error("公钥格式无效");
        }

        var byteLength = modulus.length;
        while (byteLength > 0 && der[modulus.start + modulus.length - byteLength] === 0) {
            byteLength--;
        }

        return {
            n: bytesToBigInt(der, modulus.start, modulus.length),
            e: bytesToBigInt(der, exponent.start, exponent.length),
            k: byteLength
        };
    }

    function encryptWithFallback(der, message) {
        if (typeof BigInt !== "function") {
            throw new Error("当前浏览器不支持密码加密，请改用 127.0.0.1 访问");
        }

        var key = parsePublicKey(der);
        var k = key.k;
        if (message.length > k - OAEP_OVERHEAD) {
            throw new Error("密码过长，最多 " + (k - OAEP_OVERHEAD) + " 字节");
        }

        var lHash = sha256(new Uint8Array(0));
        var dbLength = k - HASH_BYTES - 1;
        var padLength = dbLength - HASH_BYTES - 1 - message.length;

        var db = new Uint8Array(dbLength);
        db.set(lHash, 0);
        db[HASH_BYTES + padLength] = 0x01;
        db.set(message, HASH_BYTES + padLength + 1);

        var seed = randomBytes(HASH_BYTES);
        var dbMask = mgf1(seed, dbLength);
        var maskedDB = xorBytes(db, dbMask);
        var seedMask = mgf1(maskedDB, HASH_BYTES);
        var maskedSeed = xorBytes(seed, seedMask);

        var em = new Uint8Array(k);
        em.set(maskedSeed, 1);
        em.set(maskedDB, 1 + HASH_BYTES);

        var cipher = modPow(bytesToBigInt(em, 0, em.length), key.e, key.n);
        return bigIntToBytes(cipher, k);
    }

    function pemToDer(pem) {
        var body = String(pem)
            .replace(/-----BEGIN[^\n]*-----/g, "")
            .replace(/-----END[^\n]*-----/g, "")
            .replace(/\s+/g, "");
        if (!body) {
            throw new Error("公钥格式无效");
        }

        var binary = atob(body);
        var der = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) {
            der[i] = binary.charCodeAt(i);
        }
        return der;
    }

    function bytesToBase64(bytes) {
        var binary = "";
        for (var i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary);
    }

    function encryptWithSubtle(der, message) {
        return global.crypto.subtle
            .importKey("spki", der, { name: "RSA-OAEP", hash: { name: HASH_NAME } }, false, ["encrypt"])
            .then(function (key) {
                return global.crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, message);
            })
            .then(function (buffer) {
                return bytesToBase64(new Uint8Array(buffer));
            });
    }

    function fetchPublicKey() {
        return fetch("/api/public-key", { cache: "no-store" })
            .then(function (response) {
                return response.text().then(function (text) {
                    var data = null;
                    try {
                        data = JSON.parse(text);
                    } catch (e) {
                        data = null;
                    }
                    if (!response.ok || !data || !data.ok || typeof data.key !== "string") {
                        throw new Error((data && data.error) || ("获取公钥失败: HTTP " + response.status));
                    }
                    return data;
                });
            });
    }

    function encryptPassword(password) {
        if (!password) {
            return Promise.reject(new Error("密码不能为空"));
        }

        return fetchPublicKey().then(function (info) {
            var message = new TextEncoder().encode(password);
            if (info.maxBytes && message.length > info.maxBytes) {
                throw new Error("密码过长，最多 " + info.maxBytes + " 字节");
            }

            var der = pemToDer(info.key);
            if (global.crypto && global.crypto.subtle) {
                return encryptWithSubtle(der, message);
            }
            return Promise.resolve(bytesToBase64(encryptWithFallback(der, message)));
        });
    }

    global.FileSafeCrypto = {
        encryptPassword: encryptPassword
    };
})(window);