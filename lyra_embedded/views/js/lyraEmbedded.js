/**
 * Copyright © Lyra Network.
 * This file is part of Lyra plugin for PrestaShop. See COPYING.md for license details.
 *
 * @author    Lyra Network (https://www.lyra.com/)
 * @copyright Lyra Network
 * @license   https://opensource.org/licenses/afl-3.0.php Academic Free License (AFL 3.0)
 */

/**
 * REST API JS tools.
 */

var LYRA_LAST_CART = false;
var LYRA_CREATE_ORDER = true;

var lyraGetConfirmationSelector = function() {
    return $('#opc-payment-confirmation').length > 0
        ? '#opc-payment-confirmation'
        : '#payment-confirmation';
};

$(function() {
    setTimeout(function() {
        $('.lyra .kr-payment-button').click(function(e) {
            $('.lyra .kr-form-error').html('');
        });

        lyraInitRestEvents();
    }, 0);

    $('input[name="payment-option"]').on('change', async function(e) {
        let moduleName = this.getAttribute("data-module-name");
        if (moduleName !== 'lyra_embedded' && (LYRA_LAST_CART !== false)) {
            await lyraRestoreCart();
        }
    });

    // OPC replaces the payment HTML on each refresh, so the Smartform must be rendered again.
    if (typeof prestashop !== 'undefined' && typeof prestashop.on === 'function') {
        prestashop.on('opcPaymentMethodsUpdated', async function() {
            if (! document.querySelector('#opc-payment-methods #lyra-rest-wrapper .kr-smart-form')) {
                return;
            }

            if (typeof KR === 'undefined' || typeof KR.renderElements !== 'function') {
                return;
            }

            try {
                if (! document.querySelector('#opc-payment-methods #lyra-rest-wrapper .kr-smart-form iframe')) {
                    await KR.renderElements();
                }

                await lyraRefreshToken(false);
            } catch (error) {
                console.error('Lyra Smartform initialization failed.', error);
            }
        });
    }
});

var lyraRestoreCart = async function() {
    $.ajax({
        type: 'POST',
        url: decodeURIComponent(lyraEmbedded.checkoutUrl),
        async: false,
        cache: false,
        data: {
            'action': 'restoreCart',
            'data': LYRA_LAST_CART
        },
        success: function(json) {
            var response = JSON.parse(json);
            if (response.message) {
                console.log(response.message);
            }

            LYRA_LAST_CART = false;
            LYRA_CREATE_ORDER = true;
        }
    });
};

var lyraRefreshToken = async function(createOrder = true) {
    return new Promise((resolve, reject) => {
        $.ajax({
            type: 'POST',
            url: decodeURIComponent(lyraEmbedded.checkoutUrl),
            async: false,
            cache: false,
            data: {
                'action': 'refreshToken',
                'createOrder': createOrder ? '1' : '0',
            },
            success: function(json) {
                var response;
                try {
                    response = JSON.parse(json);
                } catch (error) {
                    reject(error);

                    return;
                }

                if (! response || typeof response !== 'object') {
                    reject(new Error('Invalid token response.'));

                    return;
                }

                if (response.status === 'error' || response.error) {
                    if (response.redirectUrl) {
                        window.location.href = response.redirectUrl;
                    }

                    reject(response);

                    return;
                }

                if (! response.token) {
                    reject(response);

                    return;
                }

                // Order already exists once the token has been created from an order.
                LYRA_CREATE_ORDER = ! createOrder;

                if (response.lastCart) {
                    LYRA_LAST_CART = response.lastCart;
                }

                try {
                    KR.setFormConfig({ formToken: response.token }).then(
                        function(v) {
                            KR = v.KR;
                            resolve(response);
                        },

                        reject
                    );
                } catch (error) {
                    reject(error);
                }
            },
            error: function(error) {
                console.log(JSON.stringify(error));

                reject(error);
            }
       });
   });
};

var lyraInitRestEvents = function() {
    KR.onError(async function(e) {
        $('.lyra .kr-form-error').html('<span style="color: red;"><span>' + e.errorMessage + '</span></span>');
    });

    KR.onFocus(function(e) {
        $('.lyra .kr-form-error').html('');
    });

    KR.smartForm.onClick(function({paymentMethod, action, formId}) {
        const isWalletPage = document.querySelector('[id$="lyra_embedded-wallet"]');
        if (isWalletPage) {
            return;
        }

        return lyraCanProceed(paymentMethod, action);
    });
};

var lyraCanProceed = async function(paymentMethod, action) {
    if (! lyraCheckTermsAndConditions()) {
        KR.throwCustomError(lyraTranslate("CLIENT_312"), paymentMethod);

        return false;
    }

    if (LYRA_CREATE_ORDER === false) {
        return true;
    }

    if (action === 'beforePaymentStart') {
        if (paymentMethod === 'CARDS') {
            $('.kr-payment-button').attr('disabled', 'disabled');
        } else {
            $('button.kr-method-label.kr-' + paymentMethod.toLowerCase()).attr('disabled', 'disabled');
        }
    }

    if (paymentMethod === 'CARDS') {
        // Expanded card form is selected, let's check form validity.
        try {
            await KR.validateForm();
        } catch(v) {
            console.log(v);

            if (v && v.result && typeof v.result.doOnError === 'function') {
                return v.result.doOnError();
            }

            return lyraHandleFailure(paymentMethod);
        }
    }

    try {
        await lyraRefreshToken();

        return true;
    } catch (error) {
        console.log(error);

        return lyraHandleFailure(paymentMethod);
    }
};

// Display a generic error, restore payment buttons and cancel the payment.
var lyraHandleFailure = function(paymentMethod) {
    $('.kr-payment-button').removeAttr('disabled');
    if (paymentMethod && paymentMethod !== 'CARDS') {
        $('button.kr-method-label.kr-' + paymentMethod.toLowerCase()).removeAttr('disabled');
    }

    $('.lyra .kr-form-error').html('<span style="color: red;"><span>' + lyraTranslate('ORDER_ERROR') + '</span></span>');

    return false;
};

var lyraCheckTermsAndConditions = function() {
    var approvedConditions = ($('input[name*="conditions_to_approve\"]:checked').length == $('input[name*="conditions_to_approve\"]').length);
    if (! approvedConditions || $(lyraGetConfirmationSelector() + " button.btn").prop('disabled')) {
       return false;
    }

    return true;
};

// Translate error message.
var lyraTranslate = function(code) {
    var lang = LYRA_LANGUAGE; // Global variable that contains current language.
    var messages = LYRA_ERROR_MESSAGES.hasOwnProperty(lang) ? LYRA_ERROR_MESSAGES[lang] : LYRA_ERROR_MESSAGES['en'];

    if (! messages.hasOwnProperty(code)) {
        var index = code.lastIndexOf('_');
        code = code.substring(0, index + 1) + '999';
    }

    return messages[code];
};

var LYRA_ERROR_MESSAGES = {
    fr: {
        CLIENT_312: 'Veuillez vous assurer que vous avez accepté les conditions générales de vente.',
        ORDER_ERROR: 'Une erreur est survenue lors de la préparation du paiement. Veuillez réessayer.'
    },

    en: {
        CLIENT_312: 'Please make sure you have accepted the terms and conditions.',
        ORDER_ERROR: 'An error occurred while preparing the payment. Please try again.'
    },

    de: {
        CLIENT_312: 'Bitte akzeptieren Sie unsere Allgemeinen Geschäftsbedingungen.',
        ORDER_ERROR: 'Bei der Vorbereitung der Zahlung ist ein Fehler aufgetreten. Bitte versuchen Sie es erneut.'
    },

    es: {
        CLIENT_312: 'Es necesario aceptar los términos y condiciones al final de la página para poder proceder con el pago.',
        ORDER_ERROR: 'Se ha producido un error al preparar el pago. Por favor, inténtelo de nuevo.'
    },

    br: {
        CLIENT_312: 'Certifique-se que aceitou os termos e as condições.',
        ORDER_ERROR: 'Ocorreu um erro ao preparar o pagamento. Por favor, tente novamente.'
    },

    pt: {
        CLIENT_312: 'Certifique-se que aceitou os termos e as condições.',
        ORDER_ERROR: 'Ocorreu um erro ao preparar o pagamento. Por favor, tente novamente.'
    }
};