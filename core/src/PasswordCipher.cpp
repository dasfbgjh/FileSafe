#include "PasswordCipher.h"

#include "Logger.hpp"
#include "Utils.h"

#include <openssl/bio.h>
#include <openssl/evp.h>
#include <openssl/opensslv.h>
#include <openssl/pem.h>
#include <openssl/rsa.h>

#include <vector>

namespace {

constexpr int RSA_KEY_BITS = 2048;
constexpr int OAEP_HASH_BYTES = 32;

} // namespace

PasswordCipher::PasswordCipher() {
    EVP_PKEY_CTX *ctx = EVP_PKEY_CTX_new_id( EVP_PKEY_RSA, nullptr );
    if ( ctx == nullptr ) {
        LOG_ERROR << "创建 RSA 密钥生成上下文失败";
        return;
    }

    EVP_PKEY *key = nullptr;
    bool ok = EVP_PKEY_keygen_init( ctx ) > 0 &&
              EVP_PKEY_CTX_set_rsa_keygen_bits( ctx, RSA_KEY_BITS ) > 0 &&
              EVP_PKEY_keygen( ctx, &key ) > 0;
    EVP_PKEY_CTX_free( ctx );

    if ( !ok || key == nullptr ) {
        LOG_ERROR << "生成 RSA 密钥对失败";
        if ( key != nullptr ) {
            EVP_PKEY_free( key );
        }
        return;
    }

    m_key = key;
#if OPENSSL_VERSION_NUMBER >= 0x30000000L
    m_modulusBytes = EVP_PKEY_get_size( m_key );
#else
    m_modulusBytes = EVP_PKEY_size( m_key );
#endif
    m_publicPem = exportPublicPem( m_key );

    LOG_INFO << "已生成 RSA 密钥对, 位数: " + std::to_string( RSA_KEY_BITS );
}

PasswordCipher::~PasswordCipher() {
    if ( m_key != nullptr ) {
        EVP_PKEY_free( m_key );
        m_key = nullptr;
    }
}

bool PasswordCipher::valid() const {
    return m_key != nullptr && !m_publicPem.empty();
}

const std::string &PasswordCipher::publicKeyPem() const {
    return m_publicPem;
}

int PasswordCipher::maxPlainBytes() const {
    int maxBytes = m_modulusBytes - 2 * OAEP_HASH_BYTES - 2;
    return maxBytes > 0 ? maxBytes : 0;
}

bool PasswordCipher::decryptPassword( const std::string &base64Cipher, std::string &password ) const {
    password.clear();
    if ( m_key == nullptr || base64Cipher.empty() ) {
        return false;
    }

    std::vector<unsigned char> cipher;
    if ( !cfs::utils::base64Decode( base64Cipher, cipher ) ) {
        return false;
    }

    EVP_PKEY_CTX *ctx = EVP_PKEY_CTX_new( m_key, nullptr );
    if ( ctx == nullptr ) {
        return false;
    }

    bool ok = false;
    std::vector<unsigned char> plain;
    do {
        if ( EVP_PKEY_decrypt_init( ctx ) <= 0 ) {
            break;
        }
        if ( EVP_PKEY_CTX_set_rsa_padding( ctx, RSA_PKCS1_OAEP_PADDING ) <= 0 ) {
            break;
        }
        if ( EVP_PKEY_CTX_set_rsa_oaep_md( ctx, EVP_sha256() ) <= 0 ) {
            break;
        }
        if ( EVP_PKEY_CTX_set_rsa_mgf1_md( ctx, EVP_sha256() ) <= 0 ) {
            break;
        }

        std::size_t plainLen = 0;
        if ( EVP_PKEY_decrypt( ctx, nullptr, &plainLen, cipher.data(), cipher.size() ) <= 0 ) {
            break;
        }

        plain.resize( plainLen );
        if ( EVP_PKEY_decrypt( ctx, plain.data(), &plainLen, cipher.data(), cipher.size() ) <= 0 ) {
            break;
        }
        plain.resize( plainLen );
        ok = true;
    } while ( false );

    EVP_PKEY_CTX_free( ctx );

    if ( !ok ) {
        return false;
    }

    password.assign( reinterpret_cast<const char *>( plain.data() ), plain.size() );
    return true;
}

std::string PasswordCipher::exportPublicPem( EVP_PKEY *key ) {
    BIO *bio = BIO_new( BIO_s_mem() );
    if ( bio == nullptr ) {
        return {};
    }

    std::string pem;
    if ( PEM_write_bio_PUBKEY( bio, key ) == 1 ) {
        char *data = nullptr;
        long length = BIO_get_mem_data( bio, &data );
        if ( length > 0 && data != nullptr ) {
            pem.assign( data, static_cast<std::size_t>( length ) );
        }
    }

    BIO_free( bio );
    return pem;
}