(function () {
    'use strict';

    window.FileSafeChannel = window.native;
    window.__filesafeHomeUrl = "__FILESAFE_HOME_URL__";
})();

(function () {
    'use strict';

    if (window.top === window) return;

    var MESSAGE_TYPE = 'filesafe-storage';
    var HASH_PREFIX = '#fs-storage=';

    var real;
    try {
        real = window.localStorage;
    } catch (e) {
        return;
    }
    if (!real) return;

    function forward(op, key, value) {
        try {
            window.top.postMessage({ type: MESSAGE_TYPE, op: op, key: key, value: value }, '*');
        } catch (e) { }
    }

    function readSeed() {
        var hash = window.location.hash || '';
        if (hash.indexOf(HASH_PREFIX) !== 0) return null;
        try {
            var data = JSON.parse(decodeURIComponent(hash.slice(HASH_PREFIX.length)));
            return data && typeof data === 'object' ? data : null;
        } catch (e) {
            return null;
        }
    }

    var seed = readSeed();
    if (seed) {
        for (var key in seed) {
            if (!Object.prototype.hasOwnProperty.call(seed, key)) continue;
            try {
                if (real.getItem(key) === null) real.setItem(key, String(seed[key]));
            } catch (e) { }
        }
    }

    var store = {
        getItem: function (key) {
            return real.getItem(String(key));
        },
        setItem: function (key, value) {
            var text = String(value);
            real.setItem(String(key), text);
            forward('set', String(key), text);
        },
        removeItem: function (key) {
            real.removeItem(String(key));
            forward('remove', String(key));
        },
        clear: function () {
            real.clear();
            forward('clear');
        },
        key: function (index) {
            return real.key(index);
        }
    };

    try {
        Object.defineProperty(store, 'length', {
            get: function () {
                return real.length;
            }
        });

        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            get: function () {
                return store;
            }
        });
    } catch (e) { }
})();