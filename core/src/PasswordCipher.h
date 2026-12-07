#ifndef APP_PASSWORD_CIPHER_H
#define APP_PASSWORD_CIPHER_H

#include <string>

#include <openssl/evp.h>

class PasswordCipher {
public:
    PasswordCipher();

    ~PasswordCipher();

    PasswordCipher( const PasswordCipher & ) = delete;
    PasswordCipher &operator=( const PasswordCipher & ) = delete;

    bool valid() const;

    const std::string &publicKeyPem() const;

    int maxPlainBytes() const;

    bool decryptPassword( const std::string &base64Cipher, std::string &password ) const;

private:
    static std::string exportPublicPem( EVP_PKEY *key );

    EVP_PKEY *m_key = nullptr;
    std::string m_publicPem;
    int m_modulusBytes = 0;
};

#endif // APP_PASSWORD_CIPHER_H