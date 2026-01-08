// Configuration
const API_SECRET = localStorage.getItem('secret');



//class="responses-table"
// 状态变量
let isTryItOutActive = false;
let currentOperation = null;

// ==================== 工具函数 ====================

// 隐藏所有 renderedMarkdown 元素
function hideRenderedMarkdown() {
    const markdownElements = document.querySelectorAll('.renderedMarkdown');
    markdownElements.forEach(el => {
        el.style.display = 'none';
    });
}
function modifySwaggerUIContainer() {
    // Method 1: By class name
    const schemeContainers = document.querySelectorAll('.swagger-ui .scheme-container');

    schemeContainers.forEach(container => {
        // Reset or remove specific styles as shown in your CSS comment
        container.style.background = 'none';
        container.style.boxShadow = 'none';
        container.style.margin = '0';
        container.style.padding = '0';
        container.style.zIndex = 5000;

        // Or remove all inline styles
        // container.removeAttribute('style');
    });

    // Method 2: If you want to apply the fixed style to these containers
    schemeContainers.forEach(container => {
        container.style.display = 'block';
        container.style.position = 'fixed';
        container.style.top = '0';
        container.style.left = '0';
    });
}
function hideCopyToClipboard() {
    document.querySelectorAll('.copy-to-clipboard').forEach(el => {
        el.remove();
    });
}

function hideresponses() {
    // Select all response tables except those with .live-responses-table class
    const markdownElements = document.querySelectorAll('.responses-table');
    markdownElements.forEach(el => {
        // Check if the element or its parent has the live-responses-table class
        if (!el.classList.contains('live-responses-table') &&
            !el.closest('.live-responses-table')) {
            el.style.display = 'none';
        }
    });
}
async function calculateSignature(jsonText) {
    try {
        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey(
            'raw',
            encoder.encode(API_SECRET),
            { name: 'HMAC', hash: 'SHA-384' },
            false,
            ['sign']
        );

        const signature = await crypto.subtle.sign(
            'HMAC',
            key,
            encoder.encode(jsonText)
        );

        const hashArray = Array.from(new Uint8Array(signature));
        const signatureHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

        // 在控制台输出签名
        console.log('Calculated signature:', signatureHex);

        return signatureHex;
    } catch (error) {
        console.error('Error calculating signature:', error);
        return null;
    }
}

// 查找所有签名输入字段
function findAllSignatureFields() {
    return document.querySelectorAll('input[type="text"][placeholder="X-BEX-SIGNATURE"]');
}

// 查找活动操作中的 JSON textarea
function findJsonTextarea() {
    const activeOpBlock = document.querySelector('.opblock.opblock-is-open');
    if (activeOpBlock) {
        const textarea = activeOpBlock.querySelector('textarea.body-param__text');
        if (textarea) return textarea;
    }

    const allTextareas = document.querySelectorAll('textarea.body-param__text');
    for (const textarea of allTextareas) {
        const value = textarea.value.trim();
        if (value && (value.startsWith('{') || value.startsWith('['))) {
            return textarea;
        }
    }

    return null;
}

// 查找 "Try it out" 按钮
function findTryItOutButton() {
    const activeOpBlock = document.querySelector('.opblock.opblock-is-open');
    if (activeOpBlock) {
        const button = activeOpBlock.querySelector('.try-out__btn');
        if (button && button.textContent.includes('Try it out')) {
            return button;
        }
    }

    const buttons = document.querySelectorAll('.try-out__btn');
    for (const button of buttons) {
        if (button.textContent.includes('Try it out')) {
            return button;
        }
    }

    return null;
}

// 查找当前活动操作
function getCurrentOperation() {
    const activeOpBlock = document.querySelector('.opblock.opblock-is-open');
    if (!activeOpBlock) return null;

    const pathElement = activeOpBlock.querySelector('.opblock-summary-path span');
    if (pathElement) {
        return pathElement.textContent.trim();
    }

    return null;
}

// 清理JSON文本 - 移除不可见字符和多余空格
function cleanJsonText(jsonText) {
    if (!jsonText) return '';

    // 移除所有不可见字符（除了空格、换行、制表符）
    let cleaned = jsonText.replace(/[\u200B-\u200D\uFEFF]/g, '');

    // 修复常见的JSON格式问题
    cleaned = cleaned
        .replace(/\s+/g, ' ') // 合并多个空格
        .replace(/,\s*}/g, '}') // 移除尾随逗号
        .replace(/,\s*]/g, ']') // 移除数组尾随逗号
        .replace(/(\w+):/g, '"$1":') // 为未加引号的键添加引号
        .replace(/:(\s*)([^"\d\[\]{},\s]+)/g, ':$1"$2"'); // 为未加引号的字符串值添加引号

    try {
        // 尝试解析以验证JSON格式
        JSON.parse(cleaned);
        return cleaned;
    } catch (e) {
        console.warn('Could not parse JSON after cleaning, returning original:', e.message);
        return jsonText;
    }
}

// 为所有字段设置签名
async function setSignatureToAllFields() {
    const textarea = findJsonTextarea();
    const signatureFields = findAllSignatureFields();

    if (!textarea || signatureFields.length === 0) {
        console.log('No textarea or signature fields found');
        return false;
    }

    const originalText = textarea.value.trim();
    if (!originalText || !(originalText.startsWith('{') || originalText.startsWith('['))) {
        console.log('Invalid JSON text');
        return false;
    }

    try {
        // 清理JSON文本
        const jsonText = cleanJsonText(originalText);
        console.log('JSON text for signature calculation:', jsonText);

        // 验证 JSON
        JSON.parse(jsonText);

        // 计算签名
        const signature = await calculateSignature(jsonText);
        if (!signature) {
            console.error('Failed to calculate signature');
            return false;
        }

        // 更新所有签名字段
        signatureFields.forEach(field => {
            field.value = signature;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));

            if (field.classList.contains('invalid')) {
                field.classList.remove('invalid');
            }
        });

        console.log(`Signature set for ${signatureFields.length} field(s): ${signature}`);
        return true;

    } catch (error) {
        console.error('Error setting signature:', error);
        console.log('Problematic JSON text:', originalText);
        return false;
    }
}

// 监听 JSON 变化并重新计算签名
function setupJsonChangeListener() {
    const textarea = findJsonTextarea();
    if (!textarea) return;

    // 移除旧的监听器
    if (textarea.dataset.bexListener) {
        textarea.removeEventListener('input', textarea.bexInputHandler);
    }

    const handleJsonChange = async (e) => {
        if (isTryItOutActive) {
            console.log('JSON changed, recalculating signature...');

            // 使用防抖避免频繁计算
            clearTimeout(textarea.debounceTimer);
            textarea.debounceTimer = setTimeout(async () => {
                await setSignatureToAllFields();
            }, 500);
        }
    };

    textarea.bexInputHandler = handleJsonChange;
    textarea.dataset.bexListener = 'true';

    textarea.addEventListener('input', handleJsonChange);

    // 监听粘贴事件
    textarea.addEventListener('paste', handleJsonChange);
}

// 设置 "Try it out" 按钮监听器
function setupTryItOutButton() {
    const tryItOutBtn = findTryItOutButton();

    if (!tryItOutBtn) {
        return false;
    }

    // 移除旧的监听器
    if (tryItOutBtn.dataset.bexListener) {
        tryItOutBtn.removeEventListener('click', tryItOutBtn.bexClickHandler);
    }

    const handleTryItOutClick = async (e) => {
        console.log('Try it out clicked, resetting state...');

        // 重置状态
        isTryItOutActive = true;
        currentOperation = getCurrentOperation();

        // 等待字段出现
        setTimeout(async () => {
            // 设置签名
            await setSignatureToAllFields();

            // 设置 JSON 变化监听器
            setupJsonChangeListener();
        }, 500);
    };

    tryItOutBtn.bexClickHandler = handleTryItOutClick;
    tryItOutBtn.dataset.bexListener = 'true';
    tryItOutBtn.addEventListener('click', handleTryItOutClick, true);

    return true;
}

// 初始化
function init() {
    hideRenderedMarkdown();
    hideresponses();
    hideCopyToClipboard();
    modifySwaggerUIContainer();
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.type === 'childList') {
                hideRenderedMarkdown();
                hideresponses();
                hideCopyToClipboard();
                modifySwaggerUIContainer();
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === 1) {
                        const buttons = node.querySelectorAll ? node.querySelectorAll('.try-out__btn') : [];
                        buttons.forEach(button => {
                            if (!button.dataset.bexListener && button.textContent.includes('Try it out')) {
                                setupTryItOutButton();
                            }
                        });
                    }
                });
            }
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    // 初始设置
    hideRenderedMarkdown();
    setupTryItOutButton();

    // 监听操作点击
    document.addEventListener('click', (e) => {
        const opblockSummary = e.target.closest('.opblock-summary');
        if (opblockSummary) {
            setTimeout(() => {
                hideRenderedMarkdown();
                setupTryItOutButton();
            }, 500);
        }
    });

    console.log('BitexPro Signature Helper initialized');
}

// 页面加载时启动
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// 全局函数用于手动控制
window.bitexproSignature = {
    setSignature: setSignatureToAllFields,
    hideMarkdown: hideRenderedMarkdown,
    recalculate: async () => {
        await setSignatureToAllFields();
    },
    status: () => ({
        isTryItOutActive,
        currentOperation,
        signatureFieldsCount: findAllSignatureFields().length,
        hasJsonTextarea: !!findJsonTextarea()
    })
};

// 快捷键 Ctrl+Shift+S 手动设置签名
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        setSignatureToAllFields();
    }
});

// 快捷键 Ctrl+Alt+S 强制重新计算
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && e.key === 'S') {
        e.preventDefault();
        window.bitexproSignature.recalculate();
    }
});