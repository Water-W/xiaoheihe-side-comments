# Xiaoheihe Side Comments

将小黑盒 BBS 帖子的评论区固定到网页右侧，让正文与评论可以同时阅读。

## 安装

需要先安装 [Tampermonkey](https://www.tampermonkey.net/) 或其他兼容的用户脚本管理器。

**[点击安装 Xiaoheihe Side Comments](https://raw.githubusercontent.com/Water-W/xiaoheihe-side-comments/main/xiaoheihe-side-comments.user.js)**

打开链接后，在用户脚本管理器中确认安装，再刷新小黑盒帖子页面。

## 功能

- 将评论区移动到固定的右侧面板
- 正文与评论区分别滚动，互不干扰
- 隐藏原右栏的相关内容和相关社区
- 保留网站顶部导航与帖子标题的吸顶行为
- 防止回复内容覆盖“全部评论”标题
- 评论输入框固定在面板底部
- 支持站内帖子切换与异步加载
- 浏览器宽度低于 1081px 时自动恢复网站原布局
- 支持通过用户脚本管理器检查后续版本更新

## 适用页面

- `https://www.xiaoheihe.cn/app/bbs/link*`
- `https://xiaoheihe.cn/app/bbs/link*`

## 调试

在页面控制台运行：

```js
window.__xhSideCommentsDebug()
```

可以查看当前页面、侧栏和评论区的识别状态。

## License

MIT
